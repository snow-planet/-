-- 创建数据库
CREATE DATABASE IF NOT EXISTS cnki_spider_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE cnki_spider_db;

-- 院校信息表
CREATE TABLE IF NOT EXISTS schools (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(200) NOT NULL COMMENT '院校名称',
    category VARCHAR(50) COMMENT '院校类别（公安部直属院校/地方公安院校等）',
    region VARCHAR(50) COMMENT '所在地区',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_name (name),
    INDEX idx_category (category),
    INDEX idx_region (region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='院校信息';

-- 论文信息表
CREATE TABLE IF NOT EXISTS papers (
    id INT PRIMARY KEY AUTO_INCREMENT,
    school_id INT NOT NULL COMMENT '院校ID',
    title TEXT NOT NULL COMMENT '论文标题',
    authors TEXT COMMENT '作者',
    source VARCHAR(500) COMMENT '来源（期刊/会议等）',
    publish_date VARCHAR(50) COMMENT '发表时间',
    database_name VARCHAR(100) COMMENT '数据库名称',
    cited_count INT DEFAULT 0 COMMENT '被引次数',
    download_count INT DEFAULT 0 COMMENT '下载次数',
    paper_url VARCHAR(1000) COMMENT '论文链接',
    cookie_name VARCHAR(500) COMMENT '知网内部标识',
    crawl_page INT COMMENT '爬取页码',
    crawl_seq INT COMMENT '页面内序号',
    crawl_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '爬取时间',
    INDEX idx_school_id (school_id),
    INDEX idx_publish_date (publish_date),
    INDEX idx_cited_count (cited_count),
    INDEX idx_download_count (download_count),
    INDEX idx_crawl_time (crawl_time),
    FULLTEXT idx_title (title) WITH PARSER ngram,
    FULLTEXT idx_authors (authors) WITH PARSER ngram,
    CONSTRAINT fk_papers_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='论文信息';

-- 爬虫任务表
CREATE TABLE IF NOT EXISTS spider_tasks (
    id INT PRIMARY KEY AUTO_INCREMENT,
    task_type VARCHAR(50) NOT NULL COMMENT '任务类型（manual/auto/school）',
    task_name VARCHAR(200) COMMENT '任务名称',
    school_id INT COMMENT '院校ID',
    max_pages INT DEFAULT 999 COMMENT '最大爬取页数',
    status VARCHAR(20) DEFAULT 'pending' COMMENT '任务状态（pending/running/completed/failed）',
    progress DECIMAL(5,2) DEFAULT 0 COMMENT '进度百分比',
    start_time TIMESTAMP NULL COMMENT '开始时间',
    end_time TIMESTAMP NULL COMMENT '结束时间',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_school_id (school_id),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='爬虫任务';

-- 任务日志表
CREATE TABLE IF NOT EXISTS task_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    task_id INT NOT NULL COMMENT '任务ID',
    log_level VARCHAR(20) NOT NULL COMMENT '日志级别（info/error/warning）',
    message TEXT NOT NULL COMMENT '日志消息',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_task_id (task_id),
    INDEX idx_log_level (log_level),
    INDEX idx_created_at (created_at),
    CONSTRAINT fk_task_logs_task FOREIGN KEY (task_id) REFERENCES spider_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='任务日志';

-- 数据统计表
CREATE TABLE IF NOT EXISTS school_stats (
    id INT PRIMARY KEY AUTO_INCREMENT,
    school_id INT NOT NULL,
    stat_date DATE NOT NULL COMMENT '统计日期',
    total_papers INT DEFAULT 0 COMMENT '论文总数',
    total_cited INT DEFAULT 0 COMMENT '总被引次数',
    total_downloads INT DEFAULT 0 COMMENT '总下载次数',
    avg_cited DECIMAL(10,2) DEFAULT 0 COMMENT '平均被引次数',
    avg_downloads DECIMAL(10,2) DEFAULT 0 COMMENT '平均下载次数',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_school_stat_date (school_id, stat_date),
    INDEX idx_stat_date (stat_date),
    CONSTRAINT fk_school_stats_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='院校统计';

-- 初始化院校数据（从schools.csv导入）
-- 此脚本后续由Node.js程序执行

-- 创建用户（如果不存在）
CREATE USER IF NOT EXISTS 'cnki_user'@'localhost' IDENTIFIED BY '';
GRANT ALL PRIVILEGES ON cnki_spider_db.* TO 'cnki_user'@'localhost';
FLUSH PRIVILEGES;