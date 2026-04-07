import requests
import json
import os

BASE_URL = "http://localhost:3000/api"

def import_sample_data():
    """手动导入一些示例数据用于前端显示"""
    
    # 1. 检查论文数据
    print("📊 检查现有论文数据...")
    response = requests.get(f"{BASE_URL}/papers?limit=5")
    if response.status_code == 200:
        data = response.json()
        if data.get('success'):
            papers = data.get('data', [])
            print(f"现有论文数: {len(papers)}")
    
    # 2. 获取学校列表
    print("\n📚 获取学校列表...")
    schools_response = requests.get(f"{BASE_URL}/schools")
    schools = []
    if schools_response.status_code == 200:
        schools_data = schools_response.json()
        if schools_data.get('success'):
            schools = schools_data.get('data', [])
            print(f"学校数量: {len(schools)}")
    
    if not schools:
        print("没有学校数据")
        return
    
    # 3. 获取一些示例CSV文件中的数据
    print("\n🔍 查找爬虫下载的CSV文件...")
    spider_dir = os.path.join(os.path.dirname(__file__), "..", "spider", "downloads", "schools")
    
    sample_data = []
    if os.path.exists(spider_dir):
        for school_name in os.listdir(spider_dir):
            csv_path = os.path.join(spider_dir, school_name, "results_all.csv")
            if os.path.exists(csv_path):
                print(f"找到CSV文件: {school_name}")
                # 这里可以读取CSV并导入，先简单处理
                sample_data.append({
                    "school": school_name,
                    "csv_path": csv_path
                })
                if len(sample_data) >= 3:
                    break
    
    # 4. 如果没有CSV数据，手动创建示例论文
    if not sample_data:
        print("未找到CSV文件，创建示例论文数据...")
        
        # 选择几个学校
        target_schools = schools[:3]
        
        for i, school in enumerate(target_schools):
            print(f"为 {school['name']} 创建示例论文...")
            
            papers_data = generate_sample_papers(school['id'], school['name'], count=5)
            
            # 导入论文
            for paper in papers_data:
                try:
                    response = requests.post(f"{BASE_URL}/papers", json=paper)
                    if response.status_code in [200, 201]:
                        result = response.json()
                        if result.get('success'):
                            print(f"  ✓ 导入: {paper['title'][:30]}...")
                        else:
                            print(f"  ✗ 失败: {result.get('message', '未知错误')}")
                except Exception as e:
                    print(f"  ✗ 请求失败: {e}")
        
        print("\n✅ 示例论文数据创建完成")
    
    # 5. 检查统计数据
    print("\n📈 检查统计数据...")
    stats_response = requests.get(f"{BASE_URL}/papers/stats")
    if stats_response.status_code == 200:
        stats_data = stats_response.json()
        if stats_data.get('success'):
            stats = stats_data.get('data', {})
            total_stats = stats.get('totalStats', {})
            print(f"总论文数: {total_stats.get('total_papers', 0)}")
            print(f"总引用数: {total_stats.get('total_cited', 0)}")

def generate_sample_papers(school_id, school_name, count=5):
    """生成示例论文数据"""
    papers = []
    
    # 示例主题
    themes = ["校园安全", "警务改革", "社会稳定", "社会治安", "公安教育", "犯罪心理学", "网络安全", "刑侦技术"]
    
    for i in range(count):
        theme = themes[i % len(themes)]
        
        paper = {
            "school_id": school_id,
            "title": f"{school_name}关于{theme}的研究分析",
            "authors": f"张研究员{i+1}, 李教授{i+1}",
            "source": f"公安大学学报 202{i+1}-{i+1}期",
            "publish_date": f"202{i+1}-{str(i+1).zfill(2)}-{str((i+1)*5).zfill(2)}",
            "database_name": "知网数据库",
            "cited_count": i * 10 + 5,
            "download_count": i * 20 + 15,
            "paper_url": f"https://kns.cnki.net/kcms/detail/detail.aspx?dbcode=CFLS&filename=TEST{i:05d}",
            "cookie_name": f"test_cookie_{i:04d}",
            "crawl_page": 1,
            "crawl_seq": i + 1
        }
        papers.append(paper)
    
    return papers

if __name__ == "__main__":
    print("=" * 60)
    print("手动导入示例数据工具")
    print("=" * 60)
    
    # 测试连接
    try:
        response = requests.get(f"{BASE_URL}/health", timeout=5)
        if response.status_code == 200:
            print("✅ 后端连接正常")
            import_sample_data()
        else:
            print(f"❌ 后端连接失败: HTTP {response.status_code}")
    except Exception as e:
        print(f"❌ 无法连接到后端: {e}")
        print("请确保后端服务器正在运行: node src/server.js")