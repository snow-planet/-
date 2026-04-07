import mysql.connector
import pandas as pd
from pathlib import Path
import re

def clean_int_value(value):
    """清理整数类型的值"""
    if pd.isna(value):
        return 0
    try:
        # 移除非数字字符，保留数字
        value_str = str(value).strip()
        if not value_str:
            return 0
        
        # 查找第一位数字
        match = re.search(r'\d+', value_str)
        if match:
            return int(match.group())
        return 0
    except:
        return 0

def import_corrected_data():
    """修复的导入脚本"""
    print("🔧 开始修复导入已爬取的CSV数据")
    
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
        
        print("✅ 数据库连接成功")
        
        # 读取所有CSV文件
        download_dir = Path(r"C:\Users\xueyi\Desktop\项目\downloads\schools")
        csv_files = list(download_dir.glob("*/results_all.csv"))
        
        print(f"📁 发现 {len(csv_files)} 个CSV文件")
        
        total_imported = 0
        file_count = 0
        
        for csv_file in csv_files:
            school_name = csv_file.parent.name
            file_count += 1
            
            try:
                print(f"\n📄 [{file_count}/{len(csv_files)}] 处理: {school_name}")
                
                # 手动读取CSV（避免pandas的自动类型转换问题）
                with open(csv_file, 'r', encoding='utf-8-sig') as f:
                    lines = f.readlines()
                
                if len(lines) <= 1:  # 只有标题行
                    print(f"   ⚠️  文件为空或仅标题行")
                    continue
                
                # 解析标题行
                header = lines[0].strip().split(',')
                
                print(f"   共有 {len(lines)-1} 行数据")
                
                # 插入数据
                inserted_in_file = 0
                errors_in_file = 0
                
                for i, line in enumerate(lines[1:], 1):
                    try:
                        # 处理可能有换行符的行
                        values = []
                        in_quotes = False
                        current_value = []
                        
                        # 手动解析CSV行（处理带引号的字段）
                        for char in line.strip('\n'):
                            if char == '"':
                                in_quotes = not in_quotes
                                current_value.append(char)
                            elif char == ',' and not in_quotes:
                                values.append(''.join(current_value))
                                current_value = []
                            else:
                                current_value.append(char)
                        
                        if current_value:
                            values.append(''.join(current_value))
                        
                        if len(values) < 13:  # 至少有13列
                            errors_in_file += 1
                            continue
                        
                        # 清理数据
                        try:
                            title = values[5].strip('"').strip() if len(values) > 5 else ''
                            authors = values[7].strip('"').strip() if len(values) > 7 else ''
                            source = values[8].strip('"').strip() if len(values) > 8 else ''
                            publish_date = values[9].strip('"').strip() if len(values) > 9 else ''
                            database_name = values[10].strip('"').strip() if len(values) > 10 else ''
                            
                            # 清理引用和下载数量
                            cited_str = values[11].strip('"').strip() if len(values) > 11 else ''
                            downloads_str = values[12].strip('"').strip() if len(values) > 12 else ''
                            
                            cited_count = clean_int_value(cited_str)
                            download_count = clean_int_value(downloads_str)
                            
                            paper_url = values[6].strip('"').strip() if len(values) > 6 else ''
                            cookie_name = values[13].strip('"').strip() if len(values) > 13 else ''
                            crawl_page = clean_int_value(values[3]) if len(values) > 3 else 1
                            crawl_seq = clean_int_value(values[4]) if len(values) > 4 else 1
                            
                        except Exception as parse_err:
                            errors_in_file += 1
                            continue
                        
                        # 获取school_id
                        cursor.execute("SELECT id FROM schools WHERE name = %s", (school_name,))
                        school_result = cursor.fetchone()
                        
                        if not school_result:
                            print(f"   ⚠️  学校未找到: {school_name}")
                            break
                        
                        school_id = school_result[0]
                        
                        # 插入论文
                        cursor.execute("""
                            INSERT INTO papers (
                                school_id, title, authors, source, publish_date,
                                database_name, cited_count, download_count, paper_url,
                                cookie_name, crawl_page, crawl_seq
                            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """, (
                            school_id, title[:4000], authors[:1000], source[:500], publish_date[:50],
                            database_name[:100], cited_count, download_count, paper_url[:1000],
                            cookie_name[:500], crawl_page, crawl_seq
                        ))
                        
                        inserted_in_file += 1
                        
                        # 每插入50条提交一次
                        if inserted_in_file % 50 == 0:
                            conn.commit()
                            print(f"   已导入 {inserted_in_file} 条...")
                        
                    except Exception as row_err:
                        errors_in_file += 1
                        continue
                
                # 最终提交
                conn.commit()
                
                total_imported += inserted_in_file
                print(f"   ✅ 成功导入: {inserted_in_file} 篇论文")
                print(f"   ❌ 解析失败: {errors_in_file} 行")
                
            except Exception as file_err:
                print(f"   ❌ 处理文件失败: {file_err}")
                continue
        
        # 统计总数据量
        cursor.execute("SELECT COUNT(*) FROM papers")
        total_papers = cursor.fetchone()[0]
        
        cursor.close()
        conn.close()
        
        print(f"\n🎉 导入完成!")
        print(f"📊 本次导入: {total_imported} 篇论文")
        print(f"📊 数据库总数: {total_papers} 篇论文")
        
        return total_papers
        
    except Exception as e:
        print(f"❌ 导入失败: {e}")
        return 0

if __name__ == "__main__":
    print("=" * 60)
    print("修复版 CSV数据导入脚本")
    print("=" * 60)
    
    total_papers = import_corrected_data()
    
    print("\n" + "=" * 60)
    
    # 测试API是否正常
    if total_papers > 0:
        print("\n🔍 测试API显示数据:")
        print("   院校接口: http://localhost:3000/api/schools")
        print("   论文接口: http://localhost:3000/api/papers")
        print("   统计接口: http://localhost:3000/api/papers/stats")
    
    print("\n📝 前端访问:")
    print("   1. 启动Vue3前端: npm run dev")
    print("   2. 访问: http://localhost:5173")
    print("   3. 使用我创建的 SchoolList 组件显示数据")