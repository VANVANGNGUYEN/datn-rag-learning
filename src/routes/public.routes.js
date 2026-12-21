const express = require('express');
const { pool } = require('../db');
const { asyncHandler, httpError } = require('../utils/http');

const router = express.Router();
const publicCourseQuery = `SELECT c.course_id AS courseId,c.course_code AS courseCode,c.title,c.description,
  u.full_name AS instructorName,cat.name AS categoryName,
  (SELECT COUNT(*) FROM lessons l WHERE l.course_id=c.course_id AND l.status='published') AS lessonCount,
  (SELECT COUNT(*) FROM enrollments e WHERE e.course_id=c.course_id AND e.status IN ('active','completed')) AS studentCount
  FROM courses c LEFT JOIN users u ON u.user_id=c.instructor_id
  LEFT JOIN course_category_links cl ON cl.course_id=c.course_id
  LEFT JOIN course_categories cat ON cat.category_id=cl.category_id AND cat.status='active'`;

router.get('/courses', asyncHandler(async (request, response) => {
  const search = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 100) : '';
  const page = Number(request.query.page || 1);
  const categoryId=request.query.categoryId?Number(request.query.categoryId):null;
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw httpError(400, 'Trang không hợp lệ.');
  if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||categoryId<1))throw httpError(400,'Danh mục không hợp lệ.');
  const term = `%${search}%`;
  const filter=categoryId?' AND cat.category_id=?':'';const args=categoryId?[term,term,term,categoryId]:[term,term,term];
  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM courses c
    LEFT JOIN course_category_links cl ON cl.course_id=c.course_id LEFT JOIN course_categories cat ON cat.category_id=cl.category_id AND cat.status='active'
    WHERE c.status='published' AND (c.title LIKE ? OR c.description LIKE ? OR c.course_code LIKE ?)${filter}`, args);
  const [courses] = await pool.execute(`${publicCourseQuery}
    WHERE c.status='published' AND (c.title LIKE ? OR c.description LIKE ? OR c.course_code LIKE ?)${filter}
    ORDER BY c.created_at DESC,c.course_id DESC LIMIT 9 OFFSET ?`, [...args,(page-1)*9]);
  response.json({ courses, total:Number(total), page, pageSize:9 });
}));

router.get('/courses/:courseId', asyncHandler(async (request, response) => {
  const id=Number(request.params.courseId);
  if (!Number.isSafeInteger(id) || id < 1) throw httpError(400, 'Mã khóa học không hợp lệ.');
  const [[course]] = await pool.execute(`${publicCourseQuery} WHERE c.status='published' AND c.course_id=?`, [id]);
  if (!course) throw httpError(404, 'Không tìm thấy khóa học.');
  response.json({ course });
}));

module.exports = router;
