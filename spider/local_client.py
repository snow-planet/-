"""
知网爬虫本地客户端
功能：打开浏览器让用户登录，获取Cookie后与云端后端通信
"""
import argparse
import json
import os
import time
import threading
import http.server
import socketserver
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC


PROJECT_DIR = os.path.abspath(os.path.dirname(__file__))
EDGE_PROFILE = os.path.join(PROJECT_DIR, "edge_profile")
COOKIE_FILE = os.path.join(PROJECT_DIR, "cookie.json")
SERVER_PORT = 8888


def build_driver():
    """构建Edge浏览器驱动"""
    os.makedirs(EDGE_PROFILE, exist_ok=True)
    
    options = webdriver.EdgeOptions()
    options.add_argument(f"--user-data-dir={EDGE_PROFILE}")
    options.add_argument("--disable-blink-features=AutomationControlled")
    options.add_argument("--disable-popup-blocking")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--no-sandbox")
    options.add_experimental_option("excludeSwitches", ["enable-automation"])
    options.add_experimental_option("useAutomationExtension", False)
    options.add_experimental_option("prefs", {
        "download.default_directory": os.path.join(PROJECT_DIR, "downloads"),
        "download.prompt_for_download": False,
        "profile.default_content_settings.popups": 0,
    })
    
    return webdriver.Edge(options=options)


def save_cookies(cookies):
    """保存Cookie到文件"""
    with open(COOKIE_FILE, "w", encoding="utf-8") as f:
        json.dump(cookies, f, ensure_ascii=False, indent=2)
    print(f"✅ Cookie已保存到: {COOKIE_FILE}")


def load_cookies():
    """从文件加载Cookie"""
    if os.path.exists(COOKIE_FILE):
        with open(COOKIE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return None


def login_and_get_cookie(server_url):
    """
    打开浏览器让用户登录知网
    登录成功后自动保存Cookie并通知服务器
    """
    print("=" * 50)
    print("🔐 知网登录助手")
    print("=" * 50)
    print("\n将打开Edge浏览器，请手动完成以下操作：")
    print("1. 登录知网账号")
    print("2. 确保登录状态保持")
    print("3. 关闭浏览器窗口完成登录\n")
    
    driver = build_driver()
    
    try:
        # 打开知网首页
        print("📂 正在打开知网...")
        driver.get("https://www.cnki.net/")
        time.sleep(3)
        
        # 检查是否已登录
        try:
            # 尝试点击用户名区域，检查是否有登录信息
            user_element = WebDriverWait(driver, 5).until(
                EC.presence_of_element_located((By.CSS_SELECTOR, "#username"))
            )
            print("❌ 未检测到登录状态，请手动登录...")
        except:
            pass
        
        # 等待用户手动登录
        print("⏳ 等待手动登录完成...(按回车键确认已登录)")
        input()
        
        # 获取登录后的Cookie
        cookies = driver.get_cookies()
        
        if cookies:
            # 过滤出知网相关的Cookie
            cnki_cookies = [c for c in cookies if 'cnki.net' in c.get('domain', '')]
            
            print(f"\n✅ 获取到 {len(cnki_cookies)} 个Cookie")
            
            # 保存Cookie
            save_cookies(cnki_cookies)
            
            # 通知服务器
            if server_url:
                try:
                    import requests
                    response = requests.post(
                        f"{server_url}/api/spider/cookie",
                        json={"cookies": cnki_cookies},
                        timeout=10
                    )
                    if response.status_code == 200:
                        print("✅ 已通知服务器Cookie更新")
                    else:
                        print(f"⚠️ 通知服务器失败: {response.status_code}")
                except Exception as e:
                    print(f"⚠️ 通知服务器失败: {e}")
            
            print("\n🎉 登录完成！Cookie已保存。")
            print("   现在可以在云端控制台启动爬虫了。")
        else:
            print("❌ 未获取到Cookie，请重试")
            
    except Exception as e:
        print(f"❌ 登录过程出错: {e}")
    finally:
        driver.quit()


def start_local_server(server_url, auth_code, port=SERVER_PORT):
    """启动本地HTTP服务，供云端调用"""
    
    print(f"\n🌐 本地服务启动: http://localhost:{port}")
    print(f"   状态检查: http://localhost:{port}/status")
    print(f"   触发登录: POST http://localhost:{port}/trigger-login")
    print(f"   服务器: {server_url}")
    print(f"   授权码: {auth_code}")
    print("\n按 Ctrl+C 退出\n")
    
    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path == "/status":
                cookies = load_cookies()
                if cookies:
                    self.send_response(200)
                    self.send_header("Content-type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps({"status": "online", "has_cookie": True}).encode())
                else:
                    self.send_response(200)
                    self.send_header("Content-type", "application/json")
                    self.end_headers()
                    self.wfile.write(json.dumps({"status": "online", "has_cookie": False}).encode())
            else:
                self.send_response(404)
                self.end_headers()
        
        def do_POST(self):
            if self.path == "/trigger-login":
                # 收到云端触发登录的请求
                content_length = int(self.headers.get("Content-Length", 0))
                body = self.rfile.read(content_length)
                data = json.loads(body) if body else {}
                
                # 验证auth_code
                if data.get("auth_code") != auth_code:
                    self.send_response(403)
                    self.end_headers()
                    return
                
                print("\n" + "=" * 50)
                print("📨 收到云端登录请求")
                print("=" * 50)
                
                # 在新线程中打开浏览器让用户登录
                threading.Thread(target=login_and_get_cookie, args=(server_url,)).start()
                
                self.send_response(200)
                self.send_header("Content-type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"message": "登录流程已启动"}).encode())
            else:
                self.send_response(404)
                self.end_headers()
    
    with socketserver.TCPServer(("", port), Handler) as httpd:
        httpd.serve_forever()


def main():
    parser = argparse.ArgumentParser(description="知网爬虫本地客户端")
    parser.add_argument("--server", "-s", help="云端服务器地址，如 http://124.223.5.159:3000")
    parser.add_argument("--auth", "-a", help="授权码，用于验证云端请求")
    parser.add_argument("--login", "-l", action="store_true", help="直接打开浏览器登录")
    parser.add_argument("--port", "-p", type=int, default=SERVER_PORT, help="本地服务端口")
    
    args = parser.parse_args()
    
    # 设置端口
    port = args.port
    
    if args.login or not args.server:
        # 直接登录模式
        login_and_get_cookie(args.server)
    else:
        # 启动服务模式
        if not args.auth:
            print("❌ 请提供授权码: --auth <授权码>")
            return
        start_local_server(args.server, args.auth, port)


if __name__ == "__main__":
    main()