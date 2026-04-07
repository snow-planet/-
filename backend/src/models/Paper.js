const pool = require('../../config/database');

class Paper {
  static async findAll(options = {}) {
    const { page = 1, limit = 50, schoolId, keyword, sortBy = 'publish_date', sortOrder = 'DESC', startDate, endDate } = options;
    const offset = (page - 1) * limit;

    let query = `SELECT p.*, s.name as school_name, s.category as school_category, s.region as school_region 
                 FROM papers p
                 JOIN schools s ON p.school_id = s.id`;
    let countQuery = `SELECT COUNT(*) as total FROM papers p JOIN schools s ON p.school_id = s.id`;
    const whereClauses = [];
    const params = [];

    if (schoolId) {
      whereClauses.push('p.school_id = ?');
      params.push(schoolId);
    }

    if (keyword) {
      whereClauses.push('(p.title LIKE ? OR p.authors LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    if (startDate) {
      whereClauses.push('p.publish_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      whereClauses.push('p.publish_date <= ?');
      params.push(endDate);
    }

    if (whereClauses.length > 0) {
      const whereStr = ' WHERE ' + whereClauses.join(' AND ');
      query += whereStr;
      countQuery += whereStr;
    }

    const validSortFields = ['crawl_time', 'publish_date', 'cited_count', 'download_count'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'publish_date';
    const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    query += ` ORDER BY p.${sortField} ${order} LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [[countResult]] = await pool.query(countQuery, params.slice(0, -2));
    const [rows] = await pool.query(query, params);

    return {
      data: rows,
      total: countResult.total,
      page,
      limit,
      totalPages: Math.ceil(countResult.total / limit)
    };
  }

  static async findById(id) {
    const [rows] = await pool.query(`
      SELECT p.*, s.name as school_name, s.category as school_category, s.region as school_region 
      FROM papers p
      JOIN schools s ON p.school_id = s.id
      WHERE p.id = ?
    `, [id]);
    return rows[0];
  }

  static async searchAdvanced(options = {}) {
    const { 
      schoolIds = [], 
      keywords = [], 
      startDate, 
      endDate, 
      minCited = 0, 
      minDownloads = 0,
      page = 1, 
      limit = 50 
    } = options;
    const offset = (page - 1) * limit;

    let query = `SELECT p.*, s.name as school_name, s.category as school_category, s.region as school_region 
                 FROM papers p
                 JOIN schools s ON p.school_id = s.id`;
    let countQuery = `SELECT COUNT(*) as total FROM papers p JOIN schools s ON p.school_id = s.id`;
    const whereClauses = [];
    const params = [];

    // 院校筛选
    if (schoolIds.length > 0) {
      const placeholders = schoolIds.map(() => '?').join(',');
      whereClauses.push(`p.school_id IN (${placeholders})`);
      params.push(...schoolIds);
    }

    // 关键词筛选
    if (keywords.length > 0) {
      const keywordClauses = keywords.map(() => '(p.title LIKE ? OR p.authors LIKE ?)');
      whereClauses.push(`(${keywordClauses.join(' OR ')})`);
      keywords.forEach(keyword => {
        params.push(`%${keyword}%`, `%${keyword}%`);
      });
    }

    // 发表时间筛选
    if (startDate) {
      whereClauses.push('p.publish_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      whereClauses.push('p.publish_date <= ?');
      params.push(endDate);
    }

    // 引用和下载筛选
    whereClauses.push('p.cited_count >= ?');
    params.push(minCited);
    whereClauses.push('p.download_count >= ?');
    params.push(minDownloads);

    if (whereClauses.length > 0) {
      const whereStr = ' WHERE ' + whereClauses.join(' AND ');
      query += whereStr;
      countQuery += whereStr;
    }

    query += ` ORDER BY p.cited_count DESC, p.download_count DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [[countResult]] = await pool.query(countQuery, params.slice(0, -2));
    const [rows] = await pool.query(query, params);

    return {
      data: rows,
      total: countResult.total,
      page,
      limit,
      totalPages: Math.ceil(countResult.total / limit)
    };
  }

  static async findBySchool(schoolId, options = {}) {
    const { page = 1, limit = 50, sortBy = 'publish_date', sortOrder = 'DESC' } = options;
    const offset = (page - 1) * limit;

    let query = `SELECT p.* FROM papers p WHERE p.school_id = ?`;
    let countQuery = `SELECT COUNT(*) as total FROM papers p WHERE p.school_id = ?`;
    const params = [schoolId];

    const validSortFields = ['publish_date', 'cited_count', 'download_count', 'crawl_time'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'publish_date';
    const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    query += ` ORDER BY p.${sortField} ${order} LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [[countResult]] = await pool.query(countQuery, [schoolId]);
    const [rows] = await pool.query(query, params);

    return {
      data: rows,
      total: countResult.total,
      page,
      limit,
      totalPages: Math.ceil(countResult.total / limit)
    };
  }

  static async create(paper) {
    const {
      school_id, title, authors, source, publish_date,
      database_name, cited_count, download_count, paper_url,
      cookie_name, crawl_page, crawl_seq
    } = paper;

    const [result] = await pool.query(
      `INSERT INTO papers (
        school_id, title, authors, source, publish_date,
        database_name, cited_count, download_count, paper_url,
        cookie_name, crawl_page, crawl_seq
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        school_id, title, authors || '', source || '', publish_date || '',
        database_name || '', cited_count || 0, download_count || 0, paper_url || '',
        cookie_name || '', crawl_page || 1, crawl_seq || 0
      ]
    );
    return result.insertId;
  }

  static async batchCreate(papers) {
    if (papers.length === 0) return [];

    const placeholders = papers.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(',');
    const values = [];

    papers.forEach(paper => {
      values.push(
        paper.school_id, paper.title, paper.authors || '', paper.source || '', paper.publish_date || '',
        paper.database_name || '', paper.cited_count || 0, paper.download_count || 0, paper.paper_url || '',
        paper.cookie_name || '', paper.crawl_page || 1, paper.crawl_seq || 0
      );
    });

    const query = `INSERT INTO papers (
      school_id, title, authors, source, publish_date,
      database_name, cited_count, download_count, paper_url,
      cookie_name, crawl_page, crawl_seq
    ) VALUES ${placeholders}`;

    const [result] = await pool.query(query, values);
    return result.affectedRows;
  }

  static async update(id, paper) {
    const updates = [];
    const params = [];

    Object.keys(paper).forEach(key => {
      if (paper[key] !== undefined) {
        updates.push(`${key} = ?`);
        params.push(paper[key]);
      }
    });

    if (updates.length === 0) return false;

    params.push(id);
    const query = `UPDATE papers SET ${updates.join(', ')} WHERE id = ?`;
    
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM papers WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async getTopPapers(limit = 10) {
    const [rows] = await pool.query(`
      SELECT p.*, s.name as school_name 
      FROM papers p
      JOIN schools s ON p.school_id = s.id
      ORDER BY p.cited_count DESC, p.download_count DESC
      LIMIT ?
    `, [limit]);
    return rows;
  }

  static async getStatsBySchool(schoolId) {
    const [rows] = await pool.query(`
      SELECT 
        COUNT(*) as total_papers,
        SUM(cited_count) as total_cited,
        SUM(download_count) as total_downloads,
        AVG(cited_count) as avg_cited,
        AVG(download_count) as avg_downloads,
        MIN(publish_date) as earliest_date,
        MAX(publish_date) as latest_date
      FROM papers
      WHERE school_id = ?
    `, [schoolId]);
    return rows[0] || null;
  }

  static async getYearlyStats(schoolId) {
    const [rows] = await pool.query(`
      SELECT 
        YEAR(publish_date) as year,
        COUNT(*) as paper_count,
        SUM(cited_count) as total_cited,
        SUM(download_count) as total_downloads
      FROM papers
      WHERE school_id = ? AND publish_date IS NOT NULL AND publish_date != ''
      GROUP BY YEAR(publish_date)
      ORDER BY year ASC
    `, [schoolId]);
    return rows;
  }
}

module.exports = Paper;