-- Danh mục và liên kết khóa học.
USE datn_learning;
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
