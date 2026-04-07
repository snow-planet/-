const pool = require('../../config/database');
const moment = require('moment');

class SpiderTask {
  static async create(task) {
    const { task_type, task_name, school_id, max_pages = null, update_type = 'all' } = task;
    const [result] = await pool.query(
      `INSERT INTO spider_tasks (task_type, task_name, school_id, max_pages, update_type, status) 
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [task_type, task_name, school_id, max_pages, update_type]
    );
    return result.insertId;
  }

  static async findById(id) {
    const [rows] = await pool.query(`
      SELECT st.*, s.name as school_name
      FROM spider_tasks st
      LEFT JOIN schools s ON st.school_id = s.id
      WHERE st.id = ?
    `, [id]);
    return rows[0];
  }

  static async findAll(options = {}) {
    const { page = 1, limit = 20, status, taskType } = options;
    const offset = (page - 1) * limit;

    let query = `
      SELECT st.*, s.name as school_name
      FROM spider_tasks st
      LEFT JOIN schools s ON st.school_id = s.id
    `;
    let countQuery = `SELECT COUNT(*) as total FROM spider_tasks st`;
    const whereClauses = [];
    const params = [];

    if (status) {
      whereClauses.push('st.status = ?');
      params.push(status);
    }

    if (taskType) {
      whereClauses.push('st.task_type = ?');
      params.push(taskType);
    }

    if (whereClauses.length > 0) {
      const whereStr = ' WHERE ' + whereClauses.join(' AND ');
      query += whereStr;
      countQuery += whereStr;
    }

    query += ` ORDER BY st.created_at DESC LIMIT ? OFFSET ?`;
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

  static async updateStatus(id, status, progress = null) {
    const updates = ['status = ?', 'updated_at = CURRENT_TIMESTAMP'];
    const params = [status];

    if (status === 'running' && !progress) {
      updates.push('start_time = CURRENT_TIMESTAMP');
    } else if (status === 'completed' || status === 'failed') {
      updates.push('end_time = CURRENT_TIMESTAMP');
    }

    if (progress !== null) {
      updates.push('progress = ?');
      params.push(progress);
    }

    params.push(id);

    const query = `UPDATE spider_tasks SET ${updates.join(', ')} WHERE id = ?`;
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  }

  static async updateProgress(id, progress) {
    const [result] = await pool.query(
      'UPDATE spider_tasks SET progress = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [progress, id]
    );
    return result.affectedRows > 0;
  }

  static async addLog(taskId, level, message) {
    const [result] = await pool.query(
      'INSERT INTO task_logs (task_id, log_level, message) VALUES (?, ?, ?)',
      [taskId, level, message]
    );
    return result.insertId;
  }

  static async getLogs(taskId, options = {}) {
    const { page = 1, limit = 50, level } = options;
    const offset = (page - 1) * limit;

    let query = `SELECT * FROM task_logs WHERE task_id = ?`;
    let countQuery = `SELECT COUNT(*) as total FROM task_logs WHERE task_id = ?`;
    const params = [taskId];

    if (level) {
      query += ' AND log_level = ?';
      countQuery += ' AND log_level = ?';
      params.push(level);
    }

    query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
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

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM spider_tasks WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async getRunningTasks() {
    const [rows] = await pool.query(
      'SELECT * FROM spider_tasks WHERE status = "running" ORDER BY start_time'
    );
    return rows;
  }

  static async getTaskStats() {
    const [rows] = await pool.query(`
      SELECT 
        status,
        COUNT(*) as count,
        AVG(TIMESTAMPDIFF(SECOND, start_time, end_time)) as avg_duration_seconds
      FROM spider_tasks 
      WHERE start_time IS NOT NULL AND end_time IS NOT NULL
      GROUP BY status
    `);
    return rows;
  }

  static async getRecentTasks(limit = 10) {
    const [rows] = await pool.query(`
      SELECT st.*, s.name as school_name
      FROM spider_tasks st
      LEFT JOIN schools s ON st.school_id = s.id
      ORDER BY st.created_at DESC
      LIMIT ?
    `, [limit]);
    return rows;
  }
}

module.exports = SpiderTask;