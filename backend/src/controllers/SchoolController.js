const School = require('../models/School');
const Paper = require('../models/Paper');

class SchoolController {
  static async getAllSchools(req, res) {
    try {
      const schools = await School.findAll();
      res.json({ success: true, data: schools });
    } catch (error) {
      console.error('获取院校列表失败:', error);
      res.status(500).json({ success: false, message: '获取院校列表失败', error: error.message });
    }
  }

  static async getSchoolById(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的院校ID' });
      }

      const school = await School.findById(id);
      if (!school) {
        return res.status(404).json({ success: false, message: '院校不存在' });
      }

      res.json({ success: true, data: school });
    } catch (error) {
      console.error('获取院校详情失败:', error);
      res.status(500).json({ success: false, message: '获取院校详情失败', error: error.message });
    }
  }

  static async getSchoolPapers(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的院校ID' });
      }

      const { page = 1, limit = 50, sortBy = 'publish_date', sortOrder = 'DESC' } = req.query;
      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        sortBy,
        sortOrder: sortOrder.toUpperCase()
      };

      const result = await Paper.findBySchool(id, options);
      res.json({
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages
        }
      });
    } catch (error) {
      console.error('获取院校论文失败:', error);
      res.status(500).json({ success: false, message: '获取院校论文失败', error: error.message });
    }
  }

  static async getSchoolStats(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的院校ID' });
      }

      const [stats, yearlyStats] = await Promise.all([
        Paper.getStatsBySchool(id),
        Paper.getYearlyStats(id),
        School.getStats(id)
      ]);

      const schoolStats = await School.getStats(id);

      res.json({
        success: true,
        data: {
          basicStats: schoolStats,
          paperStats: stats || {},
          yearlyStats: yearlyStats || []
        }
      });
    } catch (error) {
      console.error('获取院校统计失败:', error);
      res.status(500).json({ success: false, message: '获取院校统计失败', error: error.message });
    }
  }

  static async searchSchools(req, res) {
    try {
      const { name, category, region } = req.query;
      
      let query = 'SELECT * FROM schools WHERE 1=1';
      const params = [];

      if (name) {
        query += ' AND name LIKE ?';
        params.push(`%${name}%`);
      }

      if (category) {
        query += ' AND category = ?';
        params.push(category);
      }

      if (region) {
        query += ' AND region = ?';
        params.push(region);
      }

      query += ' ORDER BY name';

      const pool = require('../../config/database');
      const [rows] = await pool.query(query, params);

      res.json({ success: true, data: rows });
    } catch (error) {
      console.error('搜索院校失败:', error);
      res.status(500).json({ success: false, message: '搜索院校失败', error: error.message });
    }
  }

  static async createSchool(req, res) {
    try {
      const { name, category, region } = req.body;
      
      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: '院校名称不能为空' });
      }

      const id = await School.create({ name: name.trim(), category, region });
      res.status(201).json({ success: true, data: { id }, message: '创建院校成功' });
    } catch (error) {
      console.error('创建院校失败:', error);
      res.status(500).json({ success: false, message: '创建院校失败', error: error.message });
    }
  }

  static async updateSchool(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的院校ID' });
      }

      const { name, category, region } = req.body;
      
      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: '院校名称不能为空' });
      }

      const updated = await School.update(id, { name: name.trim(), category, region });
      if (!updated) {
        return res.status(404).json({ success: false, message: '院校不存在或更新失败' });
      }

      res.json({ success: true, message: '更新院校成功' });
    } catch (error) {
      console.error('更新院校失败:', error);
      res.status(500).json({ success: false, message: '更新院校失败', error: error.message });
    }
  }

  static async deleteSchool(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的院校ID' });
      }

      const deleted = await School.delete(id);
      if (!deleted) {
        return res.status(404).json({ success: false, message: '院校不存在' });
      }

      res.json({ success: true, message: '删除院校成功' });
    } catch (error) {
      console.error('删除院校失败:', error);
      res.status(500).json({ success: false, message: '删除院校失败', error: error.message });
    }
  }

  static async getPaperCountBySchool(req, res) {
    try {
      const counts = await School.getPapersCountBySchool();
      res.json({ success: true, data: counts });
    } catch (error) {
      console.error('获取院校论文数量统计失败:', error);
      res.status(500).json({ success: false, message: '获取院校论文数量统计失败', error: error.message });
    }
  }

  static async getCategories(req, res) {
    try {
      const pool = require('../../config/database');
      const [rows] = await pool.query('SELECT DISTINCT category FROM schools WHERE category IS NOT NULL AND category != "" ORDER BY category');
      const categories = rows.map(row => row.category);
      res.json({ success: true, data: categories });
    } catch (error) {
      console.error('获取院校类别失败:', error);
      res.status(500).json({ success: false, message: '获取院校类别失败', error: error.message });
    }
  }

  static async getRegions(req, res) {
    try {
      const pool = require('../../config/database');
      const [rows] = await pool.query('SELECT DISTINCT region FROM schools WHERE region IS NOT NULL AND region != "" ORDER BY region');
      const regions = rows.map(row => row.region);
      res.json({ success: true, data: regions });
    } catch (error) {
      console.error('获取地区列表失败:', error);
      res.status(500).json({ success: false, message: '获取地区列表失败', error: error.message });
    }
  }
}

module.exports = SchoolController;