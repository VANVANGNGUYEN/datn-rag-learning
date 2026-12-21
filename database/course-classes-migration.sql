USE datn_learning;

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
