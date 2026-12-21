-- Bài tập và lịch sử lần nộp; không xóa dữ liệu hiện có.
USE datn_learning;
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
