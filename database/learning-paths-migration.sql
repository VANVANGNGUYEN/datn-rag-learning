-- Các bảng lộ trình mới, không thay đổi dữ liệu học tập hiện có.
USE datn_learning;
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
