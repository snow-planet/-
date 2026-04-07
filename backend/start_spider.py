import requests
import time
import json

BASE_URL = "http://localhost:3000/api"

# 绕过可能的代理
requests.packages.urllib3.disable_warnings()
session = requests.Session()
session.trust_env = False  # 不使用系统代理

def clean_proxy_env():
    """清理代理环境变量，避免影响本地请求"""
    import os
    proxy_vars = ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']
    for var in proxy_vars:
        if var in os.environ:
            del os.environ[var]

def make_request(method, endpoint, **kwargs):
    """发送请求，不经过代理"""
    kwargs['proxies'] = {'http': None, 'https': None}
    kwargs['timeout'] = 30
    url = f"{BASE_URL}{endpoint}"
    
    if method == 'GET':
        return session.get(url, **kwargs)
    elif method == 'POST':
        return session.post(url, **kwargs)
    elif method == 'PUT':
        return session.put(url, **kwargs)
    elif method == 'DELETE':
        return session.delete(url, **kwargs)

def test_backend():
    """测试后端连接"""
    print("🔍 测试后端连接...")
    try:
        response = make_request('GET', '/health')
        if response.status_code == 200:
            data = response.json()
            print(f"✅ 后端状态: {data.get('status')} (v{data.get('version')})")
            return True
        else:
            print(f"❌ 后端响应异常: HTTP {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ 连接后端失败: {e}")
        return False

def create_task(school_id, school_name):
    """创建爬虫任务"""
    print(f"\n📝 创建爬虫任务(学校: {school_name})...")
    payload = {
        "task_type": "school",
        "task_name": f"爬取 {school_name} 论文",
        "school_id": school_id,
        "max_pages": 1  # 只爬1页测试
    }
    
    try:
        response = make_request('POST', '/spider/tasks', json=payload)
        if response.status_code == 201:
            data = response.json()
            if data.get('success'):
                task_id = data.get('data', {}).get('taskId')
                print(f"✅ 任务创建成功, ID: {task_id}")
                return task_id
        else:
            print(f"❌ 创建任务失败: HTTP {response.status_code}")
            print(f"   响应: {response.text}")
    except Exception as e:
        print(f"❌ 创建任务异常: {e}")
    
    return None

def start_task(task_id):
    """启动爬虫任务"""
    print(f"\n🚀 启动爬虫任务 {task_id}...")
    try:
        response = make_request('POST', f'/spider/tasks/{task_id}/start')
        if response.status_code == 200:
            data = response.json()
            print(f"📊 启动结果: {data.get('message')}")
            return data.get('success', False)
        else:
            print(f"❌ 启动失败: HTTP {response.status_code}")
            print(f"   响应: {response.text}")
    except Exception as e:
        print(f"❌ 启动任务异常: {e}")
    
    return False

def monitor_task(task_id, max_checks=30):
    """监控任务进度"""
    print(f"\n📊 监控任务 {task_id} 进度...")
    
    for i in range(max_checks):
        try:
            response = make_request('GET', f'/spider/tasks/{task_id}')
            if response.status_code == 200:
                data = response.json()
                if data.get('success'):
                    task = data.get('data', {}).get('task', {})
                    status = task.get('status')
                    progress = task.get('progress', 0)
                    
                    print(f"[{i+1}/{max_checks}] 状态: {status}, 进度: {progress}%")
                    
                    # 检查任务是否完成
                    if status == 'completed':
                        print("🎉 爬虫任务完成!")
                        
                        # 获取日志
                        logs_response = make_request('GET', f'/spider/tasks/{task_id}/logs?limit=10')
                        if logs_response.status_code == 200:
                            logs_data = logs_response.json()
                            if logs_data.get('success'):
                                logs = logs_data.get('data', [])
                                print("\n📝 最近日志:")
                                for log in logs[:5]:  # 显示最近5条
                                    print(f"  [{log.get('log_level')}] {log.get('message')}")
                        
                        return True
                    elif status == 'failed':
                        print("❌ 爬虫任务失败")
                        return False
                        
                    # 如果是运行状态，等待
                    if status in ['pending', 'running']:
                        time.sleep(5)  # 等待5秒
                else:
                    print(f"获取任务状态失败: {data.get('message')}")
            else:
                print(f"HTTP错误: {response.status_code}")
                
            time.sleep(5)  # 等待5秒
            
        except Exception as e:
            print(f"监控异常: {e}")
            time.sleep(5)
    
    print(f"⏰ 监控超时 ({max_checks}次检查)")
    return False

def check_papers_count(school_id):
    """检查论文数量"""
    try:
        response = make_request('GET', f'/papers?schoolId={school_id}&limit=1')
        if response.status_code == 200:
            data = response.json()
            if data.get('success'):
                pagination = data.get('pagination', {})
                total = pagination.get('total', 0)
                print(f"📄 学校ID {school_id} 现有论文: {total}篇")
                return total
    except Exception as e:
        print(f"检查论文数量失败: {e}")
    
    return 0

def main():
    print("=" * 60)
    print("知网爬虫测试脚本")
    print("=" * 60)
    
    # 清理代理环境
    clean_proxy_env()
    
    # 测试后端连接
    if not test_backend():
        return
    
    # 获取学校列表
    print("\n📚 获取学校列表...")
    try:
        response = make_request('GET', '/schools')
        if response.status_code == 200:
            data = response.json()
            if data.get('success'):
                schools = data.get('data', [])
                print(f"找到 {len(schools)} 所院校")
                
                # 选择一所学校测试
                if schools:
                    # 选择上海公安学院 (ID:14) 或第一所
                    target_school = None
                    for school in schools:
                        if school.get('id') == 14:  # 上海公安学院
                            target_school = school
                            break
                    
                    if not target_school:
                        target_school = schools[0]
                    
                    school_id = target_school.get('id')
                    school_name = target_school.get('name')
                    
                    print(f"🎯 选择测试学校: {school_name} (ID: {school_id})")
                    
                    # 检查现有论文
                    papers_before = check_papers_count(school_id)
                    
                    # 创建爬虫任务
                    task_id = create_task(school_id, school_name)
                    if not task_id:
                        return
                    
                    # 启动任务
                    if start_task(task_id):
                        # 监控任务进度
                        if monitor_task(task_id, max_checks=60):  # 监控5分钟
                            # 等待数据导入完成
                            print("\n⏳ 等待数据导入完成...")
                            time.sleep(10)
                            
                            # 检查论文数量变化
                            papers_after = check_papers_count(school_id)
                            
                            if papers_after > papers_before:
                                print(f"🎉 成功抓取 {papers_after - papers_before} 篇新论文!")
                            else:
                                print(f"📊 论文数量变化: {papers_before} -> {papers_after}")
                        else:
                            print("❌ 爬虫任务未正常完成")
                    else:
                        print("❌ 无法启动爬虫任务")
                else:
                    print("❌ 没有找到院校数据")
            else:
                print(f"❌ 获取学校列表失败: {data.get('message')}")
        else:
            print(f"❌ HTTP错误: {response.status_code}")
    except Exception as e:
        print(f"❌ 获取学校列表异常: {e}")
    
    print("\n=" * 60)
    print("测试脚本执行完成")
    print("=" * 60)

if __name__ == "__main__":
    main()