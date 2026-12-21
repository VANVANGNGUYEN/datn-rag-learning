-- Do an tot nghiep: He thong hoc tap truc tuyen tich hop RAG
-- He quan tri: MySQL 8.0+
-- File nay chi tao database va cau truc bang, khong tao tai khoan ung dung.

CREATE DATABASE IF NOT EXISTS datn_learning
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE datn_learning;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role ENUM('admin', 'teacher', 'student') NOT NULL DEFAULT 'student',
  status ENUM('active', 'locked', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  refresh_token_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  replaced_by_hash CHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash),
  CONSTRAINT fk_refresh_tokens_user
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_refresh_tokens_user_status (user_id, revoked_at, expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS courses (
  course_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instructor_id BIGINT UNSIGNED NULL,
  course_code VARCHAR(40) NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_courses_code UNIQUE (course_code),
  CONSTRAINT fk_courses_instructor
    FOREIGN KEY (instructor_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollments (
  enrollment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  status ENUM('active', 'completed', 'cancelled') NOT NULL DEFAULT 'active',
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  CONSTRAINT uq_enrollments_course_student UNIQUE (course_id, student_id),
  CONSTRAINT fk_enrollments_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_enrollments_student_status (student_id, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS topics (
  topic_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(100) NOT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_topics_course_slug UNIQUE (course_id, slug),
  CONSTRAINT uq_topics_course_order UNIQUE (course_id, sort_order),
  CONSTRAINT fk_topics_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lessons (
  lesson_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED NULL,
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(180) NOT NULL,
  content LONGTEXT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_lessons_course_slug UNIQUE (course_id, slug),
  CONSTRAINT fk_lessons_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_lessons_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE SET NULL,
  INDEX idx_lessons_course_order (course_id, sort_order)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS documents (
  document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NULL,
  topic_id BIGINT UNSIGNED NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  source_path VARCHAR(500) NOT NULL,
  file_type ENUM('text', 'pdf') NOT NULL,
  checksum_sha256 CHAR(64) NULL,
  indexing_status ENUM('pending', 'processing', 'indexed', 'failed') NOT NULL DEFAULT 'pending',
  indexing_error TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_documents_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_documents_lesson
    FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id) ON DELETE SET NULL,
  CONSTRAINT fk_documents_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE SET NULL,
  CONSTRAINT fk_documents_uploader
    FOREIGN KEY (uploaded_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_documents_scope (course_id, topic_id, indexing_status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS document_chunks (
  chunk_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  document_id BIGINT UNSIGNED NOT NULL,
  vector_store_key VARCHAR(191) NOT NULL,
  heading VARCHAR(255) NULL,
  chunk_index INT UNSIGNED NOT NULL,
  content LONGTEXT NOT NULL,
  token_count INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_chunks_vector_key UNIQUE (vector_store_key),
  CONSTRAINT uq_chunks_document_index UNIQUE (document_id, chunk_index),
  CONSTRAINT fk_chunks_document
    FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS question_bank (
  question_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  topic_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  source_document_id BIGINT UNSIGNED NULL,
  question_type ENUM('multiple_choice', 'true_false', 'short_answer') NOT NULL DEFAULT 'multiple_choice',
  difficulty ENUM('easy', 'medium', 'hard') NOT NULL,
  question_text TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT NULL,
  status ENUM('draft', 'approved', 'inactive') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_questions_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
  CONSTRAINT fk_questions_creator
    FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_questions_source
    FOREIGN KEY (source_document_id) REFERENCES documents(document_id) ON DELETE SET NULL,
  INDEX idx_questions_topic_difficulty (topic_id, difficulty, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS question_options (
  option_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  question_id BIGINT UNSIGNED NOT NULL,
  option_label CHAR(1) NOT NULL,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_options_question_label UNIQUE (question_id, option_label),
  CONSTRAINT fk_options_question
    FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quizzes (
  quiz_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  time_limit_minutes SMALLINT UNSIGNED NULL,
  max_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  status ENUM('draft', 'published', 'closed') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_quizzes_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_quizzes_creator
    FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quiz_questions (
  quiz_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  points DECIMAL(6,2) NOT NULL DEFAULT 1.00,
  PRIMARY KEY (quiz_id, question_id),
  CONSTRAINT uq_quiz_questions_order UNIQUE (quiz_id, sort_order),
  CONSTRAINT fk_quiz_questions_quiz
    FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON DELETE CASCADE,
  CONSTRAINT fk_quiz_questions_question
    FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE RESTRICT,
  CONSTRAINT chk_quiz_question_points CHECK (points > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quiz_attempts (
  attempt_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quiz_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  attempt_number SMALLINT UNSIGNED NOT NULL,
  status ENUM('in_progress', 'submitted', 'graded') NOT NULL DEFAULT 'in_progress',
  score DECIMAL(7,2) NULL,
  max_score DECIMAL(7,2) NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at DATETIME NULL,
  CONSTRAINT uq_attempts_quiz_student_number UNIQUE (quiz_id, student_id, attempt_number),
  CONSTRAINT fk_attempts_quiz
    FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON DELETE CASCADE,
  CONSTRAINT fk_attempts_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_attempts_student_time (student_id, submitted_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attempt_answers (
  answer_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  attempt_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  selected_option_id BIGINT UNSIGNED NULL,
  answer_text TEXT NULL,
  is_correct BOOLEAN NULL,
  awarded_points DECIMAL(6,2) NULL,
  answered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_answers_attempt_question UNIQUE (attempt_id, question_id),
  CONSTRAINT fk_answers_attempt
    FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(attempt_id) ON DELETE CASCADE,
  CONSTRAINT fk_answers_question
    FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE RESTRICT,
  CONSTRAINT fk_answers_option
    FOREIGN KEY (selected_option_id) REFERENCES question_options(option_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS practice_answers (
  practice_answer_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  selected_option_id BIGINT UNSIGNED NOT NULL,
  is_correct BOOLEAN NOT NULL,
  answered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_practice_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_practice_question FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE RESTRICT,
  CONSTRAINT fk_practice_option FOREIGN KEY (selected_option_id) REFERENCES question_options(option_id) ON DELETE RESTRICT,
  INDEX idx_practice_student_question (student_id, question_id, answered_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS learning_progress (
  progress_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  progress_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  first_opened_at DATETIME NULL,
  last_accessed_at DATETIME NULL,
  completed_at DATETIME NULL,
  CONSTRAINT uq_progress_student_lesson UNIQUE (student_id, lesson_id),
  CONSTRAINT fk_progress_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_lesson
    FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE,
  CONSTRAINT chk_progress_percent CHECK (progress_percent BETWEEN 0 AND 100)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS topic_mastery (
  mastery_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED NOT NULL,
  accuracy_component DECIMAL(5,4) NOT NULL DEFAULT 0,
  difficulty_component DECIMAL(5,4) NOT NULL DEFAULT 0,
  repetition_component DECIMAL(5,4) NOT NULL DEFAULT 0,
  history_component DECIMAL(5,4) NOT NULL DEFAULT 0,
  time_component DECIMAL(5,4) NOT NULL DEFAULT 0,
  mastery_score DECIMAL(5,2) NOT NULL DEFAULT 0,
  classification ENUM('urgent_review', 'reinforce', 'achieved', 'mastered') NOT NULL DEFAULT 'urgent_review',
  calculated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_mastery_student_topic UNIQUE (student_id, topic_id),
  CONSTRAINT fk_mastery_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_mastery_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
  CONSTRAINT chk_mastery_score CHECK (mastery_score BETWEEN 0 AND 100),
  INDEX idx_mastery_student_score (student_id, mastery_score)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS review_recommendations (
  recommendation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NULL,
  priority_score DECIMAL(7,4) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('pending', 'viewed', 'completed', 'dismissed') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  CONSTRAINT fk_recommendations_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_recommendations_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
  CONSTRAINT fk_recommendations_lesson
    FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id) ON DELETE SET NULL,
  INDEX idx_recommendations_student_priority (student_id, status, priority_score)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rag_queries (
  rag_query_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NULL,
  topic_id BIGINT UNSIGNED NULL,
  question TEXT NOT NULL,
  answer LONGTEXT NULL,
  answer_mode ENUM('llm_rag', 'extractive_fallback', 'no_context', 'error') NOT NULL,
  model_name VARCHAR(120) NULL,
  response_time_ms INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rag_queries_student
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_rag_queries_course
    FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_rag_queries_lesson
    FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id) ON DELETE SET NULL,
  CONSTRAINT fk_rag_queries_topic
    FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE SET NULL,
  INDEX idx_rag_queries_course_time (course_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rag_retrievals (
  rag_retrieval_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rag_query_id BIGINT UNSIGNED NOT NULL,
  chunk_id BIGINT UNSIGNED NOT NULL,
  result_position SMALLINT UNSIGNED NOT NULL,
  similarity_score DECIMAL(8,6) NOT NULL,
  CONSTRAINT uq_rag_retrieval_position UNIQUE (rag_query_id, result_position),
  CONSTRAINT fk_rag_retrieval_query
    FOREIGN KEY (rag_query_id) REFERENCES rag_queries(rag_query_id) ON DELETE CASCADE,
  CONSTRAINT fk_rag_retrieval_chunk
    FOREIGN KEY (chunk_id) REFERENCES document_chunks(chunk_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rag_experiments (
  experiment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  experiment_name VARCHAR(180) NOT NULL,
  dataset_name VARCHAR(100) NOT NULL,
  embedding_model VARCHAR(120) NOT NULL,
  llm_model VARCHAR(120) NOT NULL,
  configuration JSON NOT NULL,
  status ENUM('running', 'completed', 'failed') NOT NULL DEFAULT 'running',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rag_experiment_results (
  experiment_result_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  experiment_id BIGINT UNSIGNED NOT NULL,
  test_id VARCHAR(40) NOT NULL,
  mode ENUM('baseline', 'rag') NOT NULL,
  question TEXT NOT NULL,
  generated_answer LONGTEXT NOT NULL,
  gold_answer TEXT NOT NULL,
  gold_source VARCHAR(500) NOT NULL,
  retrieved_sources JSON NULL,
  response_time_ms INT UNSIGNED NOT NULL,
  token_f1 DECIMAL(7,6) NULL,
  groundedness DECIMAL(7,6) NULL,
  manual_correctness TINYINT UNSIGNED NULL,
  manual_groundedness TINYINT UNSIGNED NULL,
  manual_completeness TINYINT UNSIGNED NULL,
  manual_note TEXT NULL,
  CONSTRAINT uq_experiment_result UNIQUE (experiment_id, test_id, mode),
  CONSTRAINT fk_experiment_results_experiment
    FOREIGN KEY (experiment_id) REFERENCES rag_experiments(experiment_id) ON DELETE CASCADE,
  CONSTRAINT chk_manual_correctness CHECK (manual_correctness IS NULL OR manual_correctness BETWEEN 0 AND 2),
  CONSTRAINT chk_manual_groundedness CHECK (manual_groundedness IS NULL OR manual_groundedness BETWEEN 0 AND 2),
  CONSTRAINT chk_manual_completeness CHECK (manual_completeness IS NULL OR manual_completeness BETWEEN 0 AND 2)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS chat_conversations (
  conversation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL DEFAULT 'Cuộc trò chuyện mới',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_conversation_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_chat_user_updated (user_id, updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS chat_turns (
  turn_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED NULL,
  question TEXT NOT NULL,
  answer LONGTEXT NOT NULL,
  answer_mode VARCHAR(40) NOT NULL,
  sources_json JSON NOT NULL,
  feedback ENUM('helpful', 'unhelpful') NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chat_turn_conversation FOREIGN KEY (conversation_id) REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_turn_topic FOREIGN KEY (topic_id) REFERENCES topics(topic_id) ON DELETE SET NULL,
  INDEX idx_chat_turn_order (conversation_id, turn_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  reset_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_password_reset_hash UNIQUE (token_hash),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_password_reset_user (user_id, expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS study_goals (
  student_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  daily_question_goal SMALLINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_study_goals_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lesson_notes (
  note_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  content TEXT NOT NULL,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_lesson_note_student_lesson UNIQUE (student_id, lesson_id),
  CONSTRAINT fk_lesson_note_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_lesson_note_lesson FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE,
  INDEX idx_lesson_notes_student (student_id, updated_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS javascript_practice_attempts (
  attempt_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  exercise_id VARCHAR(60) NOT NULL,
  code TEXT NOT NULL,
  passed_tests SMALLINT UNSIGNED NOT NULL,
  total_tests SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_javascript_attempt_student (student_id, created_at),
  CONSTRAINT fk_javascript_attempt_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_reports (
  report_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  question_snapshot TEXT NOT NULL,
  reason ENUM('answer','content','other') NOT NULL,
  details VARCHAR(1000) NOT NULL,
  status ENUM('open','reviewing','resolved') NOT NULL DEFAULT 'open',
  response_text VARCHAR(1000) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_question_reports_course (course_id, status, created_at),
  INDEX idx_question_reports_student (student_id, created_at),
  CONSTRAINT fk_report_course FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_report_question FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE SET NULL,
  CONSTRAINT fk_report_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Các bảng lộ trình mới, không thay đổi dữ liệu học tập hiện có.

CREATE TABLE IF NOT EXISTS learning_paths (
  path_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  created_by BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NULL,
  outcomes TEXT NULL,
  prerequisites TEXT NULL,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_learning_paths_creator FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS learning_path_courses (
  path_id BIGINT UNSIGNED NOT NULL,
  course_id BIGINT UNSIGNED NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (path_id,course_id),
  UNIQUE KEY uq_learning_path_order (path_id,sort_order),
  CONSTRAINT fk_path_courses_path FOREIGN KEY (path_id) REFERENCES learning_paths(path_id) ON DELETE CASCADE,
  CONSTRAINT fk_path_courses_course FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS learning_path_enrollments (
  path_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (path_id,student_id),
  CONSTRAINT fk_path_enrollments_path FOREIGN KEY (path_id) REFERENCES learning_paths(path_id) ON DELETE CASCADE,
  CONSTRAINT fk_path_enrollments_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Bài tập và lịch sử lần nộp; không xóa dữ liệu hiện có.

CREATE TABLE IF NOT EXISTS assignments (
 assignment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 course_id BIGINT UNSIGNED NOT NULL,
 lesson_id BIGINT UNSIGNED NULL,
 created_by BIGINT UNSIGNED NULL,
 title VARCHAR(180) NOT NULL,
 instructions TEXT NOT NULL,
 rubric TEXT NULL,
 max_score DECIMAL(7,2) NOT NULL DEFAULT 10,
 due_at DATETIME NULL,
 allow_late BOOLEAN NOT NULL DEFAULT FALSE,
 allow_resubmit BOOLEAN NOT NULL DEFAULT FALSE,
 status ENUM('draft','published') NOT NULL DEFAULT 'draft',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_assign_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_assign_lesson FOREIGN KEY(lesson_id) REFERENCES lessons(lesson_id) ON DELETE SET NULL,
 CONSTRAINT fk_assign_creator FOREIGN KEY(created_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_assign_course(course_id,status)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS assignment_submissions (
 submission_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 assignment_id BIGINT UNSIGNED NOT NULL,
 student_id BIGINT UNSIGNED NOT NULL,
 version_number SMALLINT UNSIGNED NOT NULL,
 content MEDIUMTEXT NOT NULL,
 status ENUM('draft','submitted','graded') NOT NULL DEFAULT 'draft',
 submitted_at DATETIME NULL,
 is_late BOOLEAN NOT NULL DEFAULT FALSE,
 score DECIMAL(7,2) NULL,
 feedback TEXT NULL,
 graded_by BIGINT UNSIGNED NULL,
 graded_at DATETIME NULL,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_assignment_student_version(assignment_id,student_id,version_number),
 CONSTRAINT fk_submission_assignment FOREIGN KEY(assignment_id) REFERENCES assignments(assignment_id) ON DELETE CASCADE,
 CONSTRAINT fk_submission_student FOREIGN KEY(student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 CONSTRAINT fk_submission_grader FOREIGN KEY(graded_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_submissions_assignment(assignment_id,status)
) ENGINE=InnoDB;

-- Bổ sung lịch sử chấm, không thay đổi các bài nộp hiện có.

CREATE TABLE IF NOT EXISTS assignment_grade_history (
 grade_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 submission_id BIGINT UNSIGNED NOT NULL,
 graded_by BIGINT UNSIGNED NULL,
 score DECIMAL(7,2) NOT NULL,
 feedback TEXT NULL,
 graded_at DATETIME NOT NULL,
 CONSTRAINT fk_assignment_grade_submission FOREIGN KEY (submission_id) REFERENCES assignment_submissions(submission_id) ON DELETE CASCADE,
 CONSTRAINT fk_assignment_grade_user FOREIGN KEY (graded_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_assignment_grade_submission (submission_id,grade_id)
) ENGINE=InnoDB;

-- Yêu cầu kiểm duyệt và ảnh chụp nội dung gửi duyệt.

CREATE TABLE IF NOT EXISTS course_reviews (
  review_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  submitted_by BIGINT UNSIGNED NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  submit_note TEXT NULL,
  review_note TEXT NULL,
  snapshot_json JSON NOT NULL,
  snapshot_hash CHAR(64) NOT NULL,
  submitted_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  CONSTRAINT fk_course_review_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_course_review_submitter FOREIGN KEY(submitted_by) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_course_review_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_course_reviews_course(course_id,review_id),
  INDEX idx_course_reviews_status(status,submitted_at)
) ENGINE=InnoDB;

-- Phiên bản sửa bài học đã công bố; không sửa dữ liệu bài hiện tại.

CREATE TABLE IF NOT EXISTS lesson_revisions (
 revision_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 course_id BIGINT UNSIGNED NOT NULL,
 lesson_id BIGINT UNSIGNED NOT NULL,
 submitted_by BIGINT UNSIGNED NULL,
 reviewed_by BIGINT UNSIGNED NULL,
 proposed_title VARCHAR(180) NOT NULL,
 proposed_content LONGTEXT NULL,
 proposed_status ENUM('draft','published') NOT NULL,
 base_hash CHAR(64) NOT NULL,
 state ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
 review_note TEXT NULL,
 submitted_at DATETIME NOT NULL,
 reviewed_at DATETIME NULL,
 CONSTRAINT fk_lesson_revision_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_lesson_revision_lesson FOREIGN KEY(lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE,
 CONSTRAINT fk_lesson_revision_submitter FOREIGN KEY(submitted_by) REFERENCES users(user_id) ON DELETE SET NULL,
 CONSTRAINT fk_lesson_revision_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_lesson_revision_lesson(lesson_id,state),
 INDEX idx_lesson_revision_state(state,submitted_at)
) ENGINE=InnoDB;

-- Liên kết video và video đề xuất trong bản sửa bài học.

CREATE TABLE IF NOT EXISTS lesson_videos (
 lesson_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 youtube_video_id CHAR(11) NOT NULL,
 CONSTRAINT fk_lesson_video_lesson FOREIGN KEY(lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS lesson_revision_videos (
 revision_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 base_video_id CHAR(11) NULL,
 proposed_video_id CHAR(11) NULL,
 CONSTRAINT fk_lesson_revision_video FOREIGN KEY(revision_id) REFERENCES lesson_revisions(revision_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Hỗ trợ người dùng; không thay đổi dữ liệu hiện có.

CREATE TABLE IF NOT EXISTS support_tickets (
 ticket_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 title VARCHAR(180) NOT NULL,
 category ENUM('account','course','technical','other') NOT NULL,
 priority ENUM('low','normal','high') NOT NULL DEFAULT 'normal',
 status ENUM('open','in_progress','waiting_user','resolved','closed') NOT NULL DEFAULT 'open',
 created_at DATETIME NOT NULL,
 updated_at DATETIME NOT NULL,
 CONSTRAINT fk_support_ticket_user FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE,
 INDEX idx_support_ticket_status(status,updated_at),
 INDEX idx_support_ticket_user(user_id,updated_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS support_messages (
 message_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 ticket_id BIGINT UNSIGNED NOT NULL,
 sender_id BIGINT UNSIGNED NULL,
 content TEXT NOT NULL,
 created_at DATETIME NOT NULL,
 CONSTRAINT fk_support_message_ticket FOREIGN KEY(ticket_id) REFERENCES support_tickets(ticket_id) ON DELETE CASCADE,
 CONSTRAINT fk_support_message_sender FOREIGN KEY(sender_id) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_support_messages_ticket(ticket_id,message_id)
) ENGINE=InnoDB;

-- Thông báo và trạng thái đã đọc.

CREATE TABLE IF NOT EXISTS announcements (
 announcement_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 created_by BIGINT UNSIGNED NULL,
 title VARCHAR(180) NOT NULL,
 content TEXT NOT NULL,
 audience ENUM('all','role','course','user') NOT NULL,
 target_role ENUM('student','teacher','admin') NULL,
 target_course_id BIGINT UNSIGNED NULL,
 target_user_id BIGINT UNSIGNED NULL,
 status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
 created_at DATETIME NOT NULL,
 published_at DATETIME NULL,
 CONSTRAINT fk_announcement_creator FOREIGN KEY(created_by) REFERENCES users(user_id) ON DELETE SET NULL,
 CONSTRAINT fk_announcement_course FOREIGN KEY(target_course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_announcement_target FOREIGN KEY(target_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
 INDEX idx_announcement_published(status,published_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS announcement_reads (
 announcement_id BIGINT UNSIGNED NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL,
 read_at DATETIME NOT NULL,
 PRIMARY KEY(announcement_id,user_id),
 CONSTRAINT fk_announcement_read_announcement FOREIGN KEY(announcement_id) REFERENCES announcements(announcement_id) ON DELETE CASCADE,
 CONSTRAINT fk_announcement_read_user FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Bài học AI riêng theo học viên.

CREATE TABLE IF NOT EXISTS personal_ai_lessons (
 personal_lesson_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 student_id BIGINT UNSIGNED NOT NULL,
 course_id BIGINT UNSIGNED NOT NULL,
 topic_id BIGINT UNSIGNED NOT NULL,
 title VARCHAR(180) NOT NULL,
 goal VARCHAR(300) NULL,
 level ENUM('basic','intermediate','advanced') NOT NULL,
 mastery_score DECIMAL(5,2) NULL,
 content LONGTEXT NOT NULL,
 sources_json JSON NOT NULL,
 is_completed BOOLEAN NOT NULL DEFAULT FALSE,
 feedback ENUM('helpful','unhelpful') NULL,
 created_at DATETIME NOT NULL,
 updated_at DATETIME NOT NULL,
 CONSTRAINT fk_personal_lesson_student FOREIGN KEY(student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 CONSTRAINT fk_personal_lesson_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_personal_lesson_topic FOREIGN KEY(topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
 INDEX idx_personal_lesson_student(student_id,created_at)
) ENGINE=InnoDB;

-- Nhật ký thao tác quan trọng; không lưu mật khẩu hoặc nội dung yêu cầu.

CREATE TABLE IF NOT EXISTS audit_logs (
 audit_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 actor_id BIGINT UNSIGNED NULL,
 actor_role ENUM('student','teacher','admin') NOT NULL,
 action VARCHAR(60) NOT NULL,
 resource_type VARCHAR(40) NOT NULL,
 resource_id BIGINT UNSIGNED NULL,
 result ENUM('success','failure') NOT NULL,
 http_status SMALLINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL,
 CONSTRAINT fk_audit_actor FOREIGN KEY(actor_id) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_audit_time(created_at,audit_id),
 INDEX idx_audit_actor(actor_id,created_at),
 INDEX idx_audit_action(action,created_at)
) ENGINE=InnoDB;

-- Danh mục và liên kết khóa học.

CREATE TABLE IF NOT EXISTS course_categories (
 category_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 parent_id BIGINT UNSIGNED NULL,
 name VARCHAR(150) NOT NULL,
 description TEXT NULL,
 image_url VARCHAR(2048) NULL,
 sort_order INT UNSIGNED NOT NULL DEFAULT 0,
 status ENUM('active','inactive') NOT NULL DEFAULT 'active',
 CONSTRAINT fk_category_parent FOREIGN KEY(parent_id) REFERENCES course_categories(category_id) ON DELETE RESTRICT,
 INDEX idx_category_parent(parent_id,sort_order)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS course_category_links (
 course_id BIGINT UNSIGNED PRIMARY KEY,
 category_id BIGINT UNSIGNED NOT NULL,
 CONSTRAINT fk_category_link_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_category_link_category FOREIGN KEY(category_id) REFERENCES course_categories(category_id) ON DELETE RESTRICT,
 INDEX idx_category_link_category(category_id)
) ENGINE=InnoDB;

-- Lượt luyện tập AI riêng, không ảnh hưởng điểm kiểm tra chính thức.

CREATE TABLE IF NOT EXISTS ai_practice_sessions (
 session_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 student_id BIGINT UNSIGNED NOT NULL,
 course_id BIGINT UNSIGNED NOT NULL,
 topic_id BIGINT UNSIGNED NOT NULL,
 difficulty ENUM('easy','medium','hard') NOT NULL,
 status ENUM('in_progress','submitted') NOT NULL DEFAULT 'in_progress',
 questions_json JSON NOT NULL,
 sources_json JSON NOT NULL,
 answers_json JSON NULL,
 correct_count SMALLINT UNSIGNED NULL,
 created_at DATETIME NOT NULL,
 submitted_at DATETIME NULL,
 CONSTRAINT fk_ai_practice_student FOREIGN KEY(student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 CONSTRAINT fk_ai_practice_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_ai_practice_topic FOREIGN KEY(topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
 INDEX idx_ai_practice_student(student_id,created_at),
 INDEX idx_ai_practice_topic(student_id,topic_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_classes (
  class_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_class_course FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  UNIQUE KEY uq_class_course_title (course_id, title),
  INDEX idx_class_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS course_class_members (
  class_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (class_id, student_id),
  CONSTRAINT fk_class_member_class FOREIGN KEY (class_id) REFERENCES course_classes(class_id) ON DELETE CASCADE,
  CONSTRAINT fk_class_member_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  INDEX idx_class_member_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS class_groups (
  group_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_study_group_class FOREIGN KEY (class_id) REFERENCES course_classes(class_id) ON DELETE CASCADE,
  UNIQUE KEY uq_study_group_title (class_id, title),
  UNIQUE KEY uq_study_group_class (group_id, class_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS class_group_members (
  group_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, student_id),
  CONSTRAINT fk_study_group_member_group FOREIGN KEY (group_id, class_id) REFERENCES class_groups(group_id, class_id) ON DELETE CASCADE,
  CONSTRAINT fk_study_group_member_class FOREIGN KEY (class_id, student_id) REFERENCES course_class_members(class_id, student_id) ON DELETE CASCADE,
  INDEX idx_study_group_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
