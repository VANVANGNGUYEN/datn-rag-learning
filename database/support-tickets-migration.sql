-- Hỗ trợ người dùng; không thay đổi dữ liệu hiện có.
USE datn_learning;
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
