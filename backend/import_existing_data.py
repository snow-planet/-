import requests
import json
import csv
import os
import glob
from pathlib import Path

API_BASE = "http://localhost:3000/api"

def import_existing_data():
    """导入已爬取的CSV数据到数据库"""
    print("📥 开始导入已爬取的CSV数据")
    
    # 读取所有CSV文件
    download_dir = Path(r"C:\Users\xueyi\Desktop\项目\downloads\schools")
    csv_files = list(download_dir.glob("*/results_all.csv"))
    
    print(f"📁 发现 {len(csv_files)} 个CSV文件")
    
    # 获取现有学校映射
    print("🔍 获取学校映射关系...")
    schools_response = requests.get(f"{API_BASE}/schools")
    if schools_response.status_code != 200:
        print("❌ 无法获取学校列表")
        return
    
    schools_data = schools_response.json()
    if not schools_data.get('success'):
        print("❌ 获取学校列表失败")
        return
    
    # 创建学校名称到ID的映射
    school_map = {}
    for school in schools_data.get('data', []):
        school_map[school['name']] = school['id']
    
    print(f"📚 数据库中有 {len(school_map)} 所学校")
    
    # 导入每个CSV文件
    total_papers = 0
    imported_files = 0
    
    for csv_file in csv_files:
        school_name = csv_file.parent.name
        school_id = school_map.get(school_name)
        
        if not school_id:
            print(f"⚠️  未找到学校: {school_name}")
            continue
        
        print(f"\n📄 处理: {school_name} (ID: {school_id})")
        print(f"   文件: {csv_file}")
        
        # 读取CSV内容
        try:
            papers = []
            with open(csv_file, 'r', encoding='utf-8-sig') as f:
                reader = csv.DictReader(f)
                for i, row in enumerate(reader):
                    # CSV列名可能需要调整
                    paper_data = {
                        "school_id": school_id,
                        "title": row.get('title', row.get('论文标题', '')).strip(),
                        "authors": row.get('authors', row.get('作者', '')).strip(),
                        "source": row.get('source', row.get('来源', '')).strip(),
                        "publish_date": row.get('publish_date', row.get('发表时间', '')).strip(),
                        "database_name": row.get('database', row.get('database_name', '')).strip(),
                        "cited_count": int(row.get('cited', row.get('cited_count', '0')) or 0),
                        "download_count": int(row.get('downloads', row.get('download_count', '0')) or 0),
                        "paper_url": row.get('url', row.get('paper_url', '')).strip(),
                        "cookie_name": row.get('cookie_name', '').strip(),
                        "crawl_page": int(row.get('page', row.get('crawl_page', '1')) or 1),
                        "crawl_seq": int(row.get('seq', row.get('crawl_seq', '0')) or 0)
                    }
                    papers.append(paper_data)
            
            print(f"   读取到 {len(papers)} 篇论文")
            
            # 分批导入（避免请求过大）
            batch_size = 100
            for i in range(0, len(papers), batch_size):
                batch = papers[i:i+batch_size]
                
                response = requests.post(
                    f"{API_BASE}/papers/batch-import",  # 需要使用批量导入接口
                    json={
                        "school_id": school_id,
                        "papers": batch
                    },
                    timeout=30
                )
                
                if response.status_code == 200:
                    result = response.json()
                    if result.get('success'):
                        imported = result.get('data', {}).get('inserted', 0)
                        total_papers += imported
                        print(f"   批次 {i//batch_size + 1}: 导入 {imported} 篇论文")
                    else:
                        print(f"   ⚠️  批次 {i//batch_size + 1}: {result.get('message')}")
                else:
                    print(f"   ❌ 批次 {i//batch_size + 1}: HTTP {response.status_code}")
            
            imported_files += 1
            
        except Exception as e:
            print(f"   ❌ 导入失败: {e}")
    
    print(f"\n✅ 导入完成!")
    print(f"   处理文件: {imported_files}/{len(csv_files)}")
    print(f"   导入论文: {total_papers} 篇")

def create_batch_import_endpoint():
    """如果批量导入接口不存在，创建它"""
    print("🔧 检查批量导入接口...")
    
    # 先测试论文导入
    test_response = requests.post(
        f"{API_BASE}/papers",
        json={
            "school_id": 1,
            "title": "测试论文",
            "authors": "作者",
            "source": "期刊",
            "publish_date": "2023",
            "cited_count": 0,
            "download_count": 0
        }
    )
    
    if test_response.status_code == 201:
        print("✅ 单篇论文导入接口正常")
        test_id = test_response.json().get('data', {}).get('id')
        
        # 删除测试数据
        if test_id:
            requests.delete(f"{API_BASE}/papers/{test_id}")
            print("🗑️  清理测试数据")
    else:
        print(f"⚠️  论文导入测试失败: {test_response.status_code}")

def test_direct_import():
    """直接使用脚本导入数据"""
    import mysql.connector
    import pandas as pd
    
    print("🔍 直接使用Python导入...")
    
    try:
        # 连接到MySQL
        conn = mysql.connector.connect(
            host='localhost',
            port=3305,
            user='root',
            password='',
            database='cnki_spider_db',
            charset='utf8mb4'
        )
        
        cursor = conn.cursor()
        
        # 创建批量导入临时表
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS temp_papers_import (
                id INT AUTO_INCREMENT PRIMARY KEY,
                school_name VARCHAR(200),
                title TEXT,
                authors TEXT,
                source TEXT,
                publish_date VARCHAR(50),
                database_name VARCHAR(100),
                cited_count INT,
                download_count INT,
                paper_url TEXT,
                cookie_name TEXT,
                crawl_page INT,
                crawl_seq INT
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """)
        
        print("✅ 连接到数据库成功")
        
        # 读取所有CSV
        download_dir = Path(r"C:\Users\xueyi\Desktop\项目\downloads\schools")
        csv_files = list(download_dir.glob("*/results_all.csv"))
        
        print(f"📁 开始处理 {len(csv_files)} 个CSV文件")
        
        total_imported = 0
        
        for csv_file in csv_files:
            school_name = csv_file.parent.name
            
            try:
                # 读取CSV
                df = pd.read_csv(csv_file, encoding='utf-8-sig')
                print(f"\n📄 处理: {school_name} ({len(df)} 篇)")
                
                # 插入到临时表
                for _, row in df.iterrows():
                    try:
                        cursor.execute("""
                            INSERT INTO temp_papers_import (
                                school_name, title, authors, source, publish_date,
                                database_name, cited_count, download_count, paper_url,
                                cookie_name, crawl_page, crawl_seq
                            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """, (
                            school_name,
                            str(row.get('title', row.get('论文标题', '')))[:4000],
                            str(row.get('authors', row.get('作者', '')))[:1000],
                            str(row.get('source', row.get('来源', '')))[:500],
                            str(row.get('publish_date', row.get('发表时间', '')))[:50],
                            str(row.get('database', row.get('database_name', '')))[:100],
                            int(row.get('cited', row.get('cited_count', 0)) or 0),
                            int(row.get('downloads', row.get('download_count', 0)) or 0),
                            str(row.get('url', row.get('paper_url', '')))[:1000],
                            str(row.get('cookie_name', ''))[:500],
                            int(row.get('page', row.get('crawl_page', 1)) or 1),
                            int(row.get('seq', row.get('crawl_seq', 0)) or 0)
                        ))
                        total_imported += 1
                    except Exception as e:
                        print(f"   ⚠️  插入失败: {e}")
                        continue
                
                conn.commit()
                print(f"   已导入: {total_imported}")
                
            except Exception as e:
                print(f"❌ 处理文件 {csv_file} 失败: {e}")
                continue
        
        print(f"\n📊 临时表导入完成: {total_imported} 篇论文")
        
        # 现在从临时表导入到正式表
        print("\n🔄 开始从临时表导入到正式表...")
        
        # 批量导入，关联学校ID
        cursor.execute("""
            insert into papers (
                school_id, title, authors, source, publish_date,
                database_name, cited_count, download_count, paper_url,
                cookie_name, crawl_page, crawl_seq, crawl_time
            )
            select 
                s.id as school_id,
                tp.title,
                tp.authors,
                tp.source,
                tp.publish_date,
                tp.database_name,
                tp.cited_count,
                tp.download_count,
                tp.paper_url,
                tp.cookie_name,
                tp.crawl_page,
                tp.crawl_seq,
                now() as crawl_time
            from temp_papers_import tp
            join schools s on s.name = tp.school_name
            where not exists (
                select 1 from papers p 
                where p.school_id = s.id 
                and p.title = tp.title
                and p.publish_date = tp.publish_date
            )
        """)
        
        inserted_rows = cursor.rowcount
        conn.commit()
        
        print(f"✅ 正式表导入完成: {inserted_rows} 篇论文")
        
        # 清理临时表
        cursor.execute("DROP TABLE IF EXISTS temp_papers_import")
        conn.commit()
        
        cursor.close()
        conn.close()
        
        return inserted_rows
        
    except Exception as e:
        print(f"❌ 数据库连接失败: {e}")
        return 0

if __name__ == "__main__":
    print("=" * 60)
    print("导入已爬取的知网论文数据")
    print("=" * 60)
    
    # 方法1: 直接数据库导入
    imported_count = test_direct_import()
    
    print("\n🎉 导入完成！")
    print(f"📊 成功导入 {imported_count} 篇论文")
    
    # 验证数据
    print("\n🔍 验证导入结果:")
    try:
        response = requests.get(f"{API_BASE}/papers?limit=5")
        if response.status_code == 200:
            data = response.json()
            total = data.get('pagination', {}).get('total', 0)
            print(f"💾 数据库论文总数: {total}")
            
            papers = data.get('data', [])
            if papers:
                print("最近5篇论文:")
                for i, paper in enumerate(papers[:5]):
                    print(f"  {i+1}. {paper.get('title', '')[:50]}...")
        else:
            print(f"❌ 验证失败: HTTP {response.status_code}")
    except Exception as e:
        print(f"❌ 验证失败: {e}")
    
    print("\n" + "=" * 60)