const pool = require('../../config/database');

class School {
  static async findAll() {
    const [rows] = await pool.query('SELECT * FROM schools ORDER BY name');
    return rows;
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM schools WHERE id = ?', [id]);
    return rows[0];
  }

  static async findByName(name) {
    const [rows] = await pool.query('SELECT * FROM schools WHERE name LIKE ?', [`%${name}%`]);
    return rows;
  }

  static async create(school) {
    const { name, category, region } = school;
    const [result] = await pool.query(
      'INSERT INTO schools (name, category, region) VALUES (?, ?, ?)',
      [name, category, region]
    );
    return result.insertId;
  }

  static async update(id, school) {
    const { name, category, region } = school;
    const [result] = await pool.query(
      'UPDATE schools SET name = ?, category = ?, region = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [name, category, region, id]
    );
    return result.affectedRows > 0;
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM schools WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async importFromCsv(csvData) {
    const schools = [];
    const lines = csvData.trim().split('\n');
    const header = lines[0].split(',');

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      if (values.length >= 3) {
        schools.push({
          category: values[0]?.trim() || '',
          name: values[1]?.trim() || '',
          region: values[2]?.trim() || ''
        });
      }
    }

    for (const school of schools) {
      await pool.query(
        'INSERT IGNORE INTO schools (name, category, region) VALUES (?, ?, ?)',
        [school.name, school.category, school.region]
      );
    }

    return schools.length;
  }

  static async getStats(schoolId) {
    const [stats] = await pool.query(`
      SELECT 
        s.*,
        COUNT(p.id) as total_papers,
        SUM(p.cited_count) as total_cited,
        SUM(p.download_count) as total_downloads,
        AVG(p.cited_count) as avg_cited,
        AVG(p.download_count) as avg_downloads
      FROM schools s
      LEFT JOIN papers p ON s.id = p.school_id
      WHERE s.id = ?
      GROUP BY s.id
    `, [schoolId]);
    return stats[0] || null;
  }

  static async getPapersCountBySchool() {
    const [rows] = await pool.query(`
      SELECT 
        s.id,
        s.name,
        COUNT(p.id) as paper_count
      FROM schools s
      LEFT JOIN papers p ON s.id = p.school_id
      GROUP BY s.id
      ORDER BY paper_count DESC
    `);
    return rows;
  }
}

module.exports = School;