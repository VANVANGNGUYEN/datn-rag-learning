const express = require("express");
const { pool } = require("../db");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { requireCourseAccess } = require("../utils/course-access");
const { asyncHandler, httpError } = require("../utils/http");
const fs = require("fs/promises");
const path = require("path");
const config = require("../config");
const crypto = require("crypto");
const cloudFiles = require("../services/cloud-files");
const multer = require("multer");
const { indexUploadedDocument } = require("../services/uploaded-document-service");
const { lessonHash } = require('../services/lesson-revision-service');
const { parseYoutubeUrl } = require('../services/youtube-service');
const { extractDocumentText } = require("../services/document-text-service");

const router = express.Router();
router.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

router.post("/:courseId/documents/upload", allowRoles("teacher"), upload.single("file"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const topicId = Number(request.body.topicId);
  const title = String(request.body.title || "").trim();
  const lessonId = Number(request.body.lessonId) || null;
  if (!request.file || !title || title.length > 200 || !Number.isInteger(topicId) || topicId < 1) throw httpError(400, "Chọn tệp, nhập tên tài liệu và chọn chủ đề.");
  const [[topic]] = await pool.execute("SELECT topic_id FROM topics WHERE topic_id = ? AND course_id = ?", [topicId, request.params.courseId]);
  if (!topic) throw httpError(400, "Chủ đề không thuộc khóa học.");
  if (lessonId) {
    const [[lesson]] = await pool.execute("SELECT lesson_id FROM lessons WHERE lesson_id = ? AND course_id = ? AND topic_id = ?", [lessonId, request.params.courseId, topicId]);
    if (!lesson) throw httpError(400, "Bài học không thuộc chủ đề đã chọn.");
  }
  const extension = path.extname(request.file.originalname).toLowerCase();
  if (![".pdf", ".txt", ".md", ".docx", ".pptx"].includes(extension)) throw httpError(400, "Chỉ hỗ trợ tệp PDF, TXT, Markdown, DOCX hoặc PPTX.");
  try {
    const text = await extractDocumentText(request.file.buffer, request.file.originalname);
    if (!text.trim()) throw new Error("Tài liệu không có văn bản để lập chỉ mục.");
  } catch (error) { throw httpError(400, error.message || "Không thể đọc tài liệu."); }
  const generatedName = `${crypto.randomUUID()}${extension}`;
  const relativePath = `documents/uploads/${generatedName}`;
  await fs.mkdir(path.join(config.projectRoot, "documents", "uploads"), { recursive: true });
  await fs.writeFile(path.join(config.projectRoot, relativePath), request.file.buffer, { flag: "wx" });
  await cloudFiles.save(relativePath, request.file.buffer);
  const [result] = await pool.execute(
    `INSERT INTO documents (course_id, lesson_id, topic_id, uploaded_by, title, file_name, source_path, file_type, indexing_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [request.params.courseId, lessonId, topicId, request.user.userId, title, path.basename(request.file.originalname).slice(0, 255), relativePath, extension === ".pdf" ? "pdf" : "text"]
  );
  try {
    await indexUploadedDocument(result.insertId);
    response.status(201).json({ documentId: result.insertId, indexingStatus: "indexed", message: "Đã tải tài liệu và lập chỉ mục." });
  } catch (error) {
    response.status(201).json({ documentId: result.insertId, indexingStatus: "failed", message: `Đã tải tài liệu nhưng chưa lập chỉ mục: ${error.message}` });
  }
}));

router.post("/:courseId/documents/:documentId/index", allowRoles("teacher"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const [[document]] = await pool.execute("SELECT document_id FROM documents WHERE document_id = ? AND course_id = ?", [request.params.documentId, request.params.courseId]);
  if (!document) throw httpError(404, "Không tìm thấy tài liệu.");
  try { await indexUploadedDocument(document.document_id); }
  catch (error) { throw httpError(400, `Không lập được chỉ mục: ${error.message}`); }
  response.json({ message: "Đã lập chỉ mục tài liệu." });
}));

router.get("/catalog/all", allowRoles("student"), asyncHandler(async (request, response) => {
  const [courses] = await pool.execute(
    `SELECT c.course_id AS courseId, c.course_code AS courseCode, c.title, c.description,
            u.full_name AS instructorName, e.status AS enrollmentStatus
     FROM courses c LEFT JOIN users u ON u.user_id = c.instructor_id
     LEFT JOIN enrollments e ON e.course_id = c.course_id AND e.student_id = ?
     WHERE c.status = 'published' ORDER BY c.title`, [request.user.userId]);
  response.json({ courses });
}));

router.post("/:courseId/enroll", allowRoles("student"), asyncHandler(async (request, response) => {
  const courseId = Number(request.params.courseId);
  if (!Number.isInteger(courseId) || courseId < 1) throw httpError(400, "Mã khóa học không hợp lệ.");
  const [[course]] = await pool.execute("SELECT course_id FROM courses WHERE course_id = ? AND status = 'published'", [courseId]);
  if (!course) throw httpError(404, "Khóa học không tồn tại hoặc chưa công bố.");
  await pool.execute(`INSERT INTO enrollments (course_id, student_id, status) VALUES (?, ?, 'active')
    ON DUPLICATE KEY UPDATE status = IF(status = 'cancelled', 'active', status)`, [courseId, request.user.userId]);
  response.json({ message: "Đã tham gia khóa học." });
}));

router.patch("/:courseId/status", allowRoles("admin"), asyncHandler(async (request, response) => {
  const status = String(request.body.status || "");
  if (!["draft", "published", "archived"].includes(status)) throw httpError(400, "Trạng thái không hợp lệ.");
  if (status === 'published') throw httpError(409, 'Hãy duyệt yêu cầu kiểm duyệt để công bố khóa học.');
  const [result] = await pool.execute("UPDATE courses SET status = ? WHERE course_id = ?", [status, Number(request.params.courseId)]);
  if (!result.affectedRows) throw httpError(404, "Không tìm thấy khóa học.");
  response.json({ message: "Đã cập nhật trạng thái khóa học." });
}));

router.get("/", asyncHandler(async (request, response) => {
  const parameters = [];
  let accessJoin = "";
  let accessWhere = "";

  if (request.user.role === "student") {
    accessJoin = "JOIN enrollments e ON e.course_id = c.course_id AND e.student_id = ? AND e.status = 'active'";
    parameters.push(request.user.userId);
  } else if (request.user.role === "teacher") {
    accessWhere = "WHERE c.instructor_id = ?";
    parameters.push(request.user.userId);
  }

  const [rows] = await pool.execute(
    `SELECT c.course_id AS courseId, c.course_code AS courseCode, c.title,
            c.description, c.status, u.full_name AS instructorName,
            COUNT(DISTINCT l.lesson_id) AS lessonCount,
            COUNT(DISTINCT d.document_id) AS documentCount,
            COUNT(DISTINCT ce.enrollment_id) AS enrollmentCount
     FROM courses c
     ${accessJoin}
     LEFT JOIN users u ON u.user_id = c.instructor_id
     LEFT JOIN lessons l ON l.course_id = c.course_id
     LEFT JOIN documents d ON d.course_id = c.course_id
     LEFT JOIN enrollments ce ON ce.course_id = c.course_id AND ce.status = 'active'
     ${accessWhere}
     GROUP BY c.course_id
     ORDER BY c.created_at DESC`,
    parameters
  );
  response.json({ courses: rows });
}));

router.post("/", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  const courseCode = String(request.body.courseCode || "").trim().toUpperCase();
  const title = String(request.body.title || "").trim();
  const description = String(request.body.description || "").trim();
  if (!/^[A-Z0-9_-]{2,40}$/.test(courseCode)) {
    throw httpError(400, "Mã khóa học chỉ gồm chữ in hoa, số, dấu gạch ngang hoặc gạch dưới.");
  }
  if (title.length < 3 || title.length > 180) {
    throw httpError(400, "Tên khóa học phải từ 3 đến 180 ký tự.");
  }

  const instructorId = request.user.role === "teacher"
    ? request.user.userId
    : (Number(request.body.instructorId) || null);
  const [result] = await pool.execute(
    `INSERT INTO courses (instructor_id, course_code, title, description, status)
     VALUES (?, ?, ?, ?, 'draft')`,
    [instructorId, courseCode, title, description || null]
  );
  response.status(201).json({ courseId: result.insertId, message: "Đã tạo khóa học." });
}));

router.get("/:courseId", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const [rows] = await pool.execute(
    `SELECT c.course_id AS courseId, c.course_code AS courseCode, c.title,
            c.description, c.status, u.full_name AS instructorName
     FROM courses c
     LEFT JOIN users u ON u.user_id = c.instructor_id
     WHERE c.course_id = ? LIMIT 1`,
    [request.params.courseId]
  );
  response.json({ course: rows[0] });
}));

router.patch("/:courseId", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const title = String(request.body.title || "").trim();
  const description = String(request.body.description || "").trim();
  if (title.length < 3 || title.length > 180 || description.length > 10000) throw httpError(400, "Tên hoặc mô tả khóa học không hợp lệ.");
  await pool.execute("UPDATE courses SET title = ?, description = ? WHERE course_id = ?", [title, description || null, request.params.courseId]);
  response.json({ message: "Đã cập nhật khóa học." });
}));

router.delete("/:courseId", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  const courseId = Number(request.params.courseId);
  if (!Number.isSafeInteger(courseId) || courseId < 1) throw httpError(400, "Mã khóa học không hợp lệ.");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await requireCourseAccess(connection, request.user, courseId, { manage: true });
    await connection.execute("SELECT course_id FROM courses WHERE course_id = ? FOR UPDATE", [courseId]);
    // Xóa lịch sử thuộc khóa này trước để không vướng khóa ngoại tới câu hỏi và đoạn tài liệu.
    await connection.execute("DELETE FROM rag_queries WHERE course_id = ?", [courseId]);
    await connection.execute("DELETE FROM quizzes WHERE course_id = ?", [courseId]);
    const [[practiceTable]] = await connection.execute("SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'");
    if (Number(practiceTable.total)) {
      await connection.execute(`DELETE pa FROM practice_answers pa
        JOIN question_bank q ON q.question_id = pa.question_id
        JOIN topics t ON t.topic_id = q.topic_id WHERE t.course_id = ?`, [courseId]);
    }
    const [result] = await connection.execute("DELETE FROM courses WHERE course_id = ?", [courseId]);
    if (!result.affectedRows) throw httpError(404, "Không tìm thấy khóa học.");
    await connection.commit();
    response.json({ message: "Đã xóa khóa học." });
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_ROW_IS_REFERENCED_2") throw httpError(409, "Không thể xóa vì dữ liệu của khóa học đang được sử dụng ở nơi khác.");
    throw error;
  } finally { connection.release(); }
}));

router.get("/:courseId/topics", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const [rows] = await pool.execute(
    `SELECT topic_id AS topicId, slug, title, description, sort_order AS sortOrder
     FROM topics WHERE course_id = ? ORDER BY sort_order`,
    [request.params.courseId]
  );
  response.json({ topics: rows });
}));

router.post("/:courseId/topics", allowRoles("teacher"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const title = String(request.body.title || "").trim();
  const slug = String(request.body.slug || "").trim().toLowerCase();
  if (title.length < 3 || title.length > 180 || !/^[a-z0-9-]{2,100}$/.test(slug)) throw httpError(400, "Tên hoặc mã chủ đề không hợp lệ.");
  const [[order]] = await pool.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM topics WHERE course_id = ?", [request.params.courseId]);
  const [result] = await pool.execute("INSERT INTO topics (course_id, slug, title, sort_order) VALUES (?, ?, ?, ?)", [request.params.courseId, slug, title, order.nextOrder]);
  response.status(201).json({ topicId: result.insertId, message: "Đã tạo chủ đề." });
}));

router.get("/:courseId/lessons", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const studentId = request.user.role === "student" ? request.user.userId : 0;
  const [rows] = await pool.execute(
    `SELECT l.lesson_id AS lessonId, l.title, l.slug, l.content, l.status,
            l.sort_order AS sortOrder, t.topic_id AS topicId, t.title AS topicTitle,
            COALESCE(lp.progress_percent, 0) AS progressPercent,
            lp.completed_at AS completedAt,lv.youtube_video_id AS videoId
     FROM lessons l
     LEFT JOIN topics t ON t.topic_id = l.topic_id
     LEFT JOIN learning_progress lp ON lp.lesson_id = l.lesson_id AND lp.student_id = ?
     LEFT JOIN lesson_videos lv ON lv.lesson_id=l.lesson_id
     WHERE l.course_id = ? ${request.user.role === "student" ? "AND l.status = 'published'" : ""}
     ORDER BY l.sort_order`,
    [studentId, request.params.courseId]
  );
  response.json({ lessons: rows });
}));

router.get("/:courseId/lessons/:lessonId", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const [[lesson]] = await pool.execute(
    `SELECT l.lesson_id AS lessonId,l.title,l.content,l.status,l.topic_id AS topicId,lv.youtube_video_id AS videoId FROM lessons l
     LEFT JOIN lesson_videos lv ON lv.lesson_id=l.lesson_id
     WHERE l.course_id = ? AND l.lesson_id = ? ${request.user.role === "student" ? "AND l.status = 'published'" : ""}`,
    [request.params.courseId, request.params.lessonId]);
  if (!lesson) throw httpError(404, "Không tìm thấy bài học.");
  if (request.user.role === "student") {
    await pool.execute(
      `INSERT INTO learning_progress (student_id, lesson_id, progress_percent, first_opened_at, last_accessed_at)
       VALUES (?, ?, 0, UTC_TIMESTAMP(), UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE last_accessed_at = UTC_TIMESTAMP()`,
      [request.user.userId, lesson.lessonId]);
  }
  response.json({ lesson });
}));

router.patch("/:courseId/lessons/:lessonId", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const title = String(request.body.title || "").trim();
  const content = String(request.body.content || "").trim();
  const status = String(request.body.status || "");
  if (title.length < 3 || title.length > 180 || content.length > 200000 || !["draft", "published"].includes(status)) throw httpError(400, "Tên, nội dung hoặc trạng thái bài học không hợp lệ.");
  let videoId;if(request.body.videoUrl!==undefined){try{videoId=parseYoutubeUrl(request.body.videoUrl);}catch(error){throw httpError(400,error.message);}}
  const conn=await pool.getConnection();try{
    await conn.beginTransaction();await requireCourseAccess(conn,request.user,request.params.courseId,{manage:true});
    const [[course]]=await conn.execute('SELECT status FROM courses WHERE course_id=? FOR UPDATE',[request.params.courseId]);
    const [[lesson]]=await conn.execute('SELECT lesson_id AS lessonId,title,content,status,topic_id AS topicId,sort_order AS sortOrder FROM lessons WHERE lesson_id=? AND course_id=? FOR UPDATE',[request.params.lessonId,request.params.courseId]);
    if(!lesson)throw httpError(404,'Không tìm thấy bài học.');
    const [[video]]=await conn.execute('SELECT youtube_video_id AS videoId FROM lesson_videos WHERE lesson_id=? FOR UPDATE',[lesson.lessonId]);
    const currentVideo=video?.videoId||null,proposedVideo=videoId===undefined?currentVideo:videoId;
    if(course.status==='published'&&(lesson.status==='published'||status==='published')){
      const [[pending]]=await conn.execute("SELECT revision_id FROM lesson_revisions WHERE lesson_id=? AND state='pending' LIMIT 1",[lesson.lessonId]);
      if(pending)throw httpError(409,'Bài học đã có bản sửa đang chờ duyệt.');
      const [revision]=await conn.execute("INSERT INTO lesson_revisions(course_id,lesson_id,submitted_by,proposed_title,proposed_content,proposed_status,base_hash,state,submitted_at) VALUES (?,?,?,?,?,?,?,'pending',UTC_TIMESTAMP())",[request.params.courseId,lesson.lessonId,request.user.userId,title,content||null,status,lessonHash(lesson)]);
      await conn.execute('INSERT INTO lesson_revision_videos(revision_id,base_video_id,proposed_video_id) VALUES (?,?,?)',[revision.insertId,currentVideo,proposedVideo]);
      await conn.commit();return response.status(202).json({message:'Đã gửi bản sửa để kiểm duyệt. Bài học hiện tại chưa thay đổi.'});
    }
    await conn.execute('UPDATE lessons SET title=?,content=?,status=? WHERE lesson_id=? AND course_id=?',[title,content||null,status,lesson.lessonId,request.params.courseId]);
    if(proposedVideo)await conn.execute('INSERT INTO lesson_videos(lesson_id,youtube_video_id) VALUES (?,?) ON DUPLICATE KEY UPDATE youtube_video_id=VALUES(youtube_video_id)',[lesson.lessonId,proposedVideo]);
    else await conn.execute('DELETE FROM lesson_videos WHERE lesson_id=?',[lesson.lessonId]);
    await conn.commit();response.json({message:'Đã cập nhật bài học.'});
  }catch(error){await conn.rollback();if(error.code==='ER_NO_SUCH_TABLE')throw httpError(503,'Cần chạy database/lesson-revisions-migration.sql trước khi gửi bản sửa.');throw error;}finally{conn.release();}
}));

router.delete("/:courseId/lessons/:lessonId", allowRoles("teacher"), asyncHandler(async (request, response) => {
  const lessonId = Number(request.params.lessonId);
  if (!Number.isSafeInteger(lessonId) || lessonId < 1) throw httpError(400, "Mã bài học không hợp lệ.");
  const conn=await pool.getConnection();try{
    await conn.beginTransaction();await requireCourseAccess(conn,request.user,request.params.courseId,{manage:true});
    const [[course]]=await conn.execute('SELECT status FROM courses WHERE course_id=? FOR UPDATE',[Number(request.params.courseId)]);
    const [[lesson]]=await conn.execute('SELECT status FROM lessons WHERE lesson_id=? AND course_id=? FOR UPDATE',[lessonId,Number(request.params.courseId)]);
    if(!lesson)throw httpError(404,'Không tìm thấy bài học.');
    if(lesson.status==='published'&&course.status==='published')throw httpError(409,'Không thể xóa bài đang công bố trong khóa đang mở. Hãy gửi bản sửa chuyển bài về nháp để được duyệt.');
    await conn.execute('DELETE FROM lessons WHERE lesson_id=? AND course_id=?',[lessonId,Number(request.params.courseId)]);await conn.commit();response.json({message:'Đã xóa bài học.'});
  }catch(error){await conn.rollback();throw error;}finally{conn.release();}
}));

router.get("/:courseId/documents/:documentId/content", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const [[document]] = await pool.execute("SELECT title, source_path AS sourcePath, file_type AS fileType FROM documents WHERE document_id = ? AND course_id = ?", [request.params.documentId, request.params.courseId]);
  if (!document) throw httpError(404, "Không tìm thấy tài liệu.");
  const root = path.resolve(config.projectRoot, "documents");
  const source = path.resolve(config.projectRoot, document.sourcePath);
  if (!source.startsWith(root + path.sep)) throw httpError(403, "Đường dẫn tài liệu không hợp lệ.");
  let realRoot, realSource;
  try { [realRoot, realSource] = await Promise.all([fs.realpath(root), fs.realpath(source)]); } catch (error) {
    if (error.code === "ENOENT") throw httpError(404, "Tệp tài liệu chưa có trên máy chủ.");
    throw error;
  }
  if (!realSource.toLowerCase().startsWith(realRoot.toLowerCase() + path.sep)) throw httpError(403, "Đường dẫn tài liệu không hợp lệ.");
  if (document.fileType === "pdf") return response.sendFile(realSource);
  const content = await extractDocumentText(await fs.readFile(realSource), realSource);
  response.json({ title: document.title, content });
}));

router.get("/:courseId/results", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const courseId = Number(request.params.courseId);
  const [results] = await pool.execute(
    `SELECT qa.attempt_id AS attemptId, u.full_name AS studentName, u.email, q.title AS quizTitle, qa.score, qa.max_score AS maxScore,
            qa.attempt_number AS attemptNumber, qa.submitted_at AS submittedAt
     FROM quiz_attempts qa JOIN quizzes q ON q.quiz_id = qa.quiz_id JOIN users u ON u.user_id = qa.student_id
     WHERE q.course_id = ? AND qa.status = 'graded' ORDER BY qa.submitted_at DESC LIMIT 200`, [courseId]);
  const [[summary]] = await pool.execute(
    `SELECT COUNT(*) AS attemptCount, COUNT(DISTINCT qa.student_id) AS studentCount,
            ROUND(AVG(qa.score / NULLIF(qa.max_score, 0) * 100), 1) AS averagePercent
     FROM quiz_attempts qa JOIN quizzes q ON q.quiz_id = qa.quiz_id
     WHERE q.course_id = ? AND qa.status = 'graded'`, [courseId]);
  const [topics] = await pool.execute(
    `SELECT t.topic_id AS topicId, t.title AS topicTitle, COUNT(aa.answer_id) AS answerCount,
            SUM(aa.is_correct = 1) AS correctCount,
            ROUND(100 * SUM(aa.is_correct = 1) / NULLIF(COUNT(aa.answer_id), 0), 1) AS correctPercent
     FROM attempt_answers aa JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id AND qa.status = 'graded'
     JOIN quizzes q ON q.quiz_id = qa.quiz_id JOIN question_bank qb ON qb.question_id = aa.question_id
     JOIN topics t ON t.topic_id = qb.topic_id AND t.course_id = q.course_id
     WHERE q.course_id = ? GROUP BY t.topic_id, t.title
     ORDER BY correctPercent, answerCount DESC, t.topic_id`, [courseId]);
  response.json({ results, summary, topics });
}));

router.get("/:courseId/results/:attemptId", allowRoles("teacher", "admin"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const attemptId = Number(request.params.attemptId);
  if (!Number.isSafeInteger(attemptId) || attemptId < 1) throw httpError(400, "Lượt làm bài không hợp lệ.");
  const [[attempt]] = await pool.execute(
    `SELECT qa.attempt_id AS attemptId, qa.score, qa.max_score AS maxScore, qa.attempt_number AS attemptNumber,
            qa.submitted_at AS submittedAt, q.title AS quizTitle, u.full_name AS studentName
     FROM quiz_attempts qa JOIN quizzes q ON q.quiz_id = qa.quiz_id JOIN users u ON u.user_id = qa.student_id
     WHERE qa.attempt_id = ? AND q.course_id = ? AND qa.status = 'graded'`, [attemptId, request.params.courseId]);
  if (!attempt) throw httpError(404, "Không tìm thấy kết quả trong khóa học này.");
  const [answers] = await pool.execute(
    `SELECT qb.question_text AS questionText, t.title AS topicTitle, aa.is_correct AS isCorrect,
            COALESCE(o.option_text, aa.answer_text) AS selectedAnswer, qb.correct_answer AS correctAnswer, qb.explanation
     FROM attempt_answers aa JOIN question_bank qb ON qb.question_id = aa.question_id
     JOIN topics t ON t.topic_id = qb.topic_id LEFT JOIN question_options o ON o.option_id = aa.selected_option_id
     WHERE aa.attempt_id = ? ORDER BY aa.answer_id`, [attemptId]);
  response.json({ attempt, answers });
}));

router.post("/:courseId/lessons", allowRoles("teacher"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const title = String(request.body.title || "").trim();
  const slug = String(request.body.slug || "").trim().toLowerCase();
  const content = String(request.body.content || "").trim();
  const topicId = Number(request.body.topicId) || null;
  if (title.length < 3 || !/^[a-z0-9-]{2,120}$/.test(slug)) {
    throw httpError(400, "Tên bài học hoặc slug không hợp lệ.");
  }

  if (topicId) {
    const [topics] = await pool.execute("SELECT topic_id FROM topics WHERE topic_id = ? AND course_id = ?", [topicId, request.params.courseId]);
    if (!topics.length) throw httpError(400, "Chủ đề không thuộc khóa học này.");
  }

  const [orderRows] = await pool.execute(
    "SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM lessons WHERE course_id = ?",
    [request.params.courseId]
  );
  const [result] = await pool.execute(
    `INSERT INTO lessons (course_id, topic_id, slug, title, content, sort_order, status)
     VALUES (?, ?, ?, ?, ?, ?, 'draft')`,
    [request.params.courseId, topicId, slug, title, content || null, orderRows[0].nextOrder]
  );
  response.status(201).json({ lessonId: result.insertId, message: "Đã tạo bài học." });
}));

router.get("/:courseId/documents", asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId);
  const [rows] = await pool.execute(
    `SELECT d.document_id AS documentId, d.title, d.file_name AS fileName,
            d.source_path AS sourcePath, d.file_type AS fileType,
            d.indexing_status AS indexingStatus, t.title AS topicTitle,
            l.title AS lessonTitle, d.created_at AS createdAt
     FROM documents d
     LEFT JOIN topics t ON t.topic_id = d.topic_id
     LEFT JOIN lessons l ON l.lesson_id = d.lesson_id
     WHERE d.course_id = ? ORDER BY d.created_at DESC`,
    [request.params.courseId]
  );
  response.json({ documents: rows });
}));

router.post("/:courseId/documents", allowRoles("teacher"), asyncHandler(async (request, response) => {
  await requireCourseAccess(pool, request.user, request.params.courseId, { manage: true });
  const title = String(request.body.title || "").trim();
  const fileName = String(request.body.fileName || "").trim();
  const sourcePath = String(request.body.sourcePath || "").trim();
  const fileType = request.body.fileType === "pdf" ? "pdf" : "text";
  if (!title || !fileName || !sourcePath) {
    throw httpError(400, "Tên tài liệu, tên file và đường dẫn nguồn là bắt buộc.");
  }

  const topicId = Number(request.body.topicId) || null;
  const lessonId = Number(request.body.lessonId) || null;
  if (topicId) {
    const [topics] = await pool.execute("SELECT topic_id FROM topics WHERE topic_id = ? AND course_id = ?", [topicId, request.params.courseId]);
    if (!topics.length) throw httpError(400, "Chủ đề không thuộc khóa học này.");
  }
  if (lessonId) {
    const [lessons] = await pool.execute("SELECT lesson_id FROM lessons WHERE lesson_id = ? AND course_id = ?", [lessonId, request.params.courseId]);
    if (!lessons.length) throw httpError(400, "Bài học không thuộc khóa học này.");
  }

  const [result] = await pool.execute(
    `INSERT INTO documents
       (course_id, lesson_id, topic_id, uploaded_by, title, file_name, source_path, file_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      request.params.courseId,
      lessonId,
      topicId,
      request.user.userId,
      title,
      fileName,
      sourcePath,
      fileType
    ]
  );
  response.status(201).json({ documentId: result.insertId, message: "Đã thêm tài liệu." });
}));

module.exports = router;
