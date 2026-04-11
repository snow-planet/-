"""
导出Edge浏览器知网Cookie
使用方法：运行后按回车，然后在弹出的浏览器中登录知网，登录成功后回来按回车
"""
import os
import json
import time
from selenium import webdriver
from selenium.webdriver.edge.service import Service

def export_cnki_cookies():
    project_dir = os.path.abspath(os.path.dirname(__file__))
    profile_dir = os.path.join(project_dir, "edge_profile")
    cookies_file = os.path.join(project_dir, "cnki_cookies.json")
    
    # 使用已有的profile（你登录过的）
    options = webdriver.EdgeOptions()
    options.add_argument(f"--user-data-dir={profile_dir}")
    options.add_argument("--disable-blink-features=AutomationControlled")
    
    driver = webdriver.Edge(options=options)
    
    try:
        print("=" * 50)
        print("请在浏览器中完成以下操作：")
        print("1. 手动登录知网 (www.cnki.net)")
        print("2. 确保登录状态正常")
        print("3. 回到此窗口按回车继续")
        print("=" * 50)
        input("登录完成后按回车继续...")
        
        # 获取知网Cookie
        driver.get("https://www.cnki.net/")
        time.sleep(2)
        
        cookies = driver.get_cookies()
        
        # 过滤知网相关的Cookie
        cnki_cookies = [c for c in cookies if 'cnki' in c['domain'].lower()]
        
        # 保存到文件
        with open(cookies_file, 'w', encoding='utf-8') as f:
            json.dump(cnki_cookies, f, ensure_ascii=False, indent=2)
        
        print(f"\n✅ Cookie已导出到: {cookies_file}")
        print(f"共 {len(cnki_cookies)} 个Cookie")
        print("\n主要Cookie:")
        for c in cnki_cookies[:5]:
            print(f"  - {c['name']}: {c['value'][:30]}...")
            
    finally:
        driver.quit()

if __name__ == "__main__":
    export_cnki_cookies()