const Paper = require('../models/Paper');

class PaperController {
  static async getAllPapers(req, res) {
    try {
      const { 
        page = 1, 
        limit = 50, 
        schoolId, 
        keyword, 
        sortBy = 'publish_date', 
        sortOrder = 'DESC',
        startDate,
        endDate
      } = req.query;

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        schoolId: schoolId ? parseInt(schoolId) : undefined,
        keyword,
        sortBy,
        sortOrder: sortOrder.toUpperCase(),
        startDate,
        endDate
      };

      const result = await Paper.findAll(options);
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
      console.error('获取论文列表失败:', error);
      res.status(500).json({ success: false, message: '获取论文列表失败', error: error.message });
    }
  }

  static async getPaperById(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的论文ID' });
      }

      const paper = await Paper.findById(id);
      if (!paper) {
        return res.status(404).json({ success: false, message: '论文不存在' });
      }

      res.json({ success: true, data: paper });
    } catch (error) {
      console.error('获取论文详情失败:', error);
      res.status(500).json({ success: false, message: '获取论文详情失败', error: error.message });
    }
  }

  static async getTopPapers(req, res) {
    try {
      const limit = parseInt(req.query.limit) || 10;
      const papers = await Paper.getTopPapers(limit);
      res.json({ success: true, data: papers });
    } catch (error) {
      console.error('获取热门论文失败:', error);
      res.status(500).json({ success: false, message: '获取热门论文失败', error: error.message });
    }
  }

  static async searchPapers(req, res) {
    try {
      const {
        schoolIds = '',
        keywords = '',
        startDate,
        endDate,
        minCited = 0,
        minDownloads = 0,
        page = 1,
        limit = 50
      } = req.query;

      const schoolIdArray = schoolIds 
        ? schoolIds.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id))
        : [];
      
      const keywordArray = keywords 
        ? keywords.split(',').map(kw => kw.trim()).filter(kw => kw)
        : [];

      const options = {
        schoolIds: schoolIdArray,
        keywords: keywordArray,
        startDate,
        endDate,
        minCited: parseInt(minCited),
        minDownloads: parseInt(minDownloads),
        page: parseInt(page),
        limit: parseInt(limit)
      };

      const result = await Paper.searchAdvanced(options);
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
      console.error('高级搜索论文失败:', error);
      res.status(500).json({ success: false, message: '高级搜索论文失败', error: error.message });
    }
  }

  static async createPaper(req, res) {
    try {
      const {
        school_id,
        title,
        authors,
        source,
        publish_date,
        database_name,
        cited_count,
        download_count,
        paper_url,
        cookie_name,
        crawl_page,
        crawl_seq
      } = req.body;

      if (!school_id || !title) {
        return res.status(400).json({ success: false, message: '学校和标题不能为空' });
      }

      const id = await Paper.create({
        school_id: parseInt(school_id),
        title: title.trim(),
        authors: authors?.trim(),
        source: source?.trim(),
        publish_date: publish_date?.trim(),
        database_name: database_name?.trim(),
        cited_count: parseInt(cited_count || '0'),
        download_count: parseInt(download_count || '0'),
        paper_url: paper_url?.trim(),
        cookie_name: cookie_name?.trim(),
        crawl_page: parseInt(crawl_page || '1'),
        crawl_seq: parseInt(crawl_seq || '0')
      });

      res.status(201).json({ success: true, data: { id }, message: '创建论文成功' });
    } catch (error) {
      console.error('创建论文失败:', error);
      res.status(500).json({ success: false, message: '创建论文失败', error: error.message });
    }
  }

  static async updatePaper(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的论文ID' });
      }

      const updates = {};
      const fields = [
        'title', 'authors', 'source', 'publish_date', 'database_name',
        'cited_count', 'download_count', 'paper_url', 'cookie_name',
        'crawl_page', 'crawl_seq'
      ];

      fields.forEach(field => {
        if (req.body[field] !== undefined) {
          if (field.includes('count') || field.includes('page') || field.includes('seq')) {
            updates[field] = parseInt(req.body[field]);
          } else {
            updates[field] = req.body[field].trim();
          }
        }
      });

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ success: false, message: '没有提供更新字段' });
      }

      const updated = await Paper.update(id, updates);
      if (!updated) {
        return res.status(404).json({ success: false, message: '论文不存在或更新失败' });
      }

      res.json({ success: true, message: '更新论文成功' });
    } catch (error) {
      console.error('更新论文失败:', error);
      res.status(500).json({ success: false, message: '更新论文失败', error: error.message });
    }
  }

  static async deletePaper(req, res) {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ success: false, message: '无效的论文ID' });
      }

      const deleted = await Paper.delete(id);
      if (!deleted) {
        return res.status(404).json({ success: false, message: '论文不存在' });
      }

      res.json({ success: true, message: '删除论文成功' });
    } catch (error) {
      console.error('删除论文失败:', error);
      res.status(500).json({ success: false, message: '删除论文失败', error: error.message });
    }
  }

  static async getStats(req, res) {
    try {
      const { schoolId } = req.query;
      
      if (schoolId) {
        const stats = await Paper.getStatsBySchool(parseInt(schoolId));
        const yearlyStats = await Paper.getYearlyStats(parseInt(schoolId));
        res.json({ success: true, data: { stats, yearlyStats } });
      } else {
        const pool = require('../../config/database');
        const [[totalStats]] = await pool.query(`
          SELECT 
            COUNT(*) as total_papers,
            SUM(cited_count) as total_cited,
            SUM(download_count) as total_downloads,
            AVG(cited_count) as avg_cited,
            AVG(download_count) as avg_downloads
          FROM papers
        `);

        const [yearlyStats] = await pool.query(`
          SELECT 
            YEAR(publish_date) as year,
            COUNT(*) as paper_count,
            SUM(cited_count) as total_cited,
            SUM(download_count) as total_downloads
          FROM papers
          WHERE publish_date IS NOT NULL AND publish_date != ''
          GROUP BY YEAR(publish_date)
          ORDER BY year DESC
          LIMIT 10
        `);

        const [schoolStats] = await pool.query(`
          SELECT 
            s.name as school_name,
            COUNT(p.id) as paper_count,
            SUM(p.cited_count) as total_cited,
            SUM(p.download_count) as total_downloads
          FROM schools s
          LEFT JOIN papers p ON s.id = p.school_id
          GROUP BY s.id
          ORDER BY paper_count DESC
          LIMIT 10
        `);

        res.json({ 
          success: true, 
          data: { 
            totalStats, 
            yearlyStats, 
            schoolStats 
          } 
        });
      }
    } catch (error) {
      console.error('获取统计信息失败:', error);
      res.status(500).json({ success: false, message: '获取统计信息失败', error: error.message });
    }
  }

  static async getYearlyDistribution(req, res) {
    try {
      const { schoolId } = req.query;
      console.log('📊 getYearlyDistribution called, schoolId:', schoolId);
      
      let stats;
      if (schoolId) {
        stats = await Paper.getYearlyStats(parseInt(schoolId));
      } else {
        const pool = require('../../config/database');
        const [rows] = await pool.query(`
          SELECT 
            YEAR(publish_date) as year,
            COUNT(*) as paper_count,
            SUM(cited_count) as total_cited,
            SUM(download_count) as total_downloads
          FROM papers
          WHERE publish_date IS NOT NULL AND publish_date != ''
          GROUP BY YEAR(publish_date)
          ORDER BY year ASC
        `);
        stats = rows;
      }
      
      console.log('📊 stats:', stats);
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('获取年份分布失败:', error);
      res.status(500).json({ success: false, message: '获取年份分布失败', error: error.message });
    }
  }

  static async batchDelete(req, res) {
    try {
      const { ids } = req.body;
      
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, message: '请提供要删除的论文ID数组' });
      }

      const validIds = ids.map(id => parseInt(id)).filter(id => !isNaN(id));
      if (validIds.length === 0) {
        return res.status(400).json({ success: false, message: '无效的论文ID' });
      }

      const placeholders = validIds.map(() => '?').join(',');
      const pool = require('../../config/database');
      const [result] = await pool.query(`DELETE FROM papers WHERE id IN (${placeholders})`, validIds);

      res.json({ success: true, message: `成功删除 ${result.affectedRows} 篇论文` });
    } catch (error) {
      console.error('批量删除论文失败:', error);
      res.status(500).json({ success: false, message: '批量删除论文失败', error: error.message });
    }
  }
}

module.exports = PaperController;