import argparse
import csv
import os
import re
import time
from dataclasses import dataclass

def _ensure_no_proxy_for_localhost() -> None:
    existing = os.environ.get("NO_PROXY") or os.environ.get("no_proxy") or ""
    parts = [p.strip() for p in existing.split(",") if p.strip()]
    for host in ["127.0.0.1", "localhost"]:
        if host not in parts:
            parts.append(host)
    value = ",".join(parts)
    os.environ["NO_PROXY"] = value
    os.environ["no_proxy"] = value


_ensure_no_proxy_for_localhost()

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import NoSuchElementException, TimeoutException, WebDriverException, SessionNotCreatedException


@dataclass(frozen=True)
class SchoolRow:
    category: str
    name: str
    region: str


def sanitize_filename(name: str) -> str:
    name = name.strip()
    name = re.sub(r'[\\/:*?"<>|]+', '_', name)
    name = re.sub(r'\s+', '_', name)
    return name[:80] if len(name) > 80 else name


def ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def read_schools(csv_path: str) -> list[SchoolRow]:
    schools: list[SchoolRow] = []
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            category = (row.get("院校类别") or "").strip()
            name = (row.get("院校名称") or "").strip()
            region = (row.get("所在地区") or "").strip()
            if not name:
                continue
            schools.append(SchoolRow(category=category, name=name, region=region))
    return schools


def build_driver(download_dir: str) -> webdriver.Edge:
    project_dir = os.path.abspath(os.path.dirname(__file__))
    base_profile_dir = os.path.join(project_dir, "edge_profile")
    ensure_dir(base_profile_dir)

    options = webdriver.EdgeOptions()
    options.add_argument(f"--user-data-dir={base_profile_dir}")
    options.add_argument("--disable-blink-features=AutomationControlled")
    options.add_argument("--disable-popup-blocking")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-benchmarking")
    options.add_argument("--disable-extensions")
    options.add_argument("--disable-background-networking")
    options.add_argument("--disable-default-apps")
    options.add_argument("--disable-sync")
    options.add_argument("--disable-translate")
    options.add_argument("--metrics-recording-only")
    options.add_argument("--mute-audio")
    options.add_argument("--no-first-run")
    options.add_argument("--safebrowsing-disable-auto-update")
    options.add_argument("--ignore-certificate-errors")
    options.add_argument("--ignore-ssl-errors")
    options.add_argument("--ignore-certificate-errors-spki-list")
    # 反检测配置
    options.add_experimental_option("excludeSwitches", ["enable-automation", "enable-blink-features=AutomationControlled"])
    options.add_experimental_option("useAutomationExtension", False)
    options.add_experimental_option(
        "prefs",
        {
            "download.default_directory": download_dir,
            "download.prompt_for_download": False,
            "download.directory_upgrade": True,
            "safebrowsing.enabled": True,
            "profile.default_content_settings.popups": 0,
            "profile.default_content_setting_values.notifications": 2,
        },
    )
    try:
        driver = webdriver.Edge(options=options)
    except SessionNotCreatedException:
        alt_profile_dir = os.path.join(project_dir, f"edge_profile_{int(time.time())}")
        ensure_dir(alt_profile_dir)
        options = webdriver.EdgeOptions()
        options.add_argument(f"--user-data-dir={alt_profile_dir}")
        options.add_argument("--disable-blink-features=AutomationControlled")
        options.add_argument("--disable-popup-blocking")
        options.add_experimental_option("excludeSwitches", ["enable-automation"])
        options.add_experimental_option("useAutomationExtension", False)
        options.add_experimental_option(
            "prefs",
            {
                "download.default_directory": download_dir,
                "download.prompt_for_download": False,
                "download.directory_upgrade": True,
                "safebrowsing.enabled": True,
                "profile.default_content_settings.popups": 0,
            },
        )
        driver = webdriver.Edge(options=options)

    try:
        driver.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": download_dir})
    except Exception:
        try:
            driver.execute_cdp_cmd("Page.setDownloadBehavior", {"behavior": "allow", "downloadPath": download_dir})
        except Exception:
            pass

    try:
        driver.execute_cdp_cmd(
            "Page.addScriptToEvaluateOnNewDocument",
            {
                "source": """
                Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
                """,
            },
        )
    except Exception:
        pass

    return driver


def set_cookies(driver: webdriver.Edge) -> None:
    """设置登录Cookie - 从文件读取"""
    project_dir = os.path.abspath(os.path.dirname(__file__))
    cookies_file = os.path.join(project_dir, "cnki_cookies.json")
    
    if not os.path.exists(cookies_file):
        print("⚠️ Cookie文件不存在，请先运行 export_cookies.py 导出Cookie")
        return
    
    try:
        with open(cookies_file, 'r', encoding='utf-8') as f:
            cookies = json.load(f)
        
        # 先访问知网建立会话
        try:
            driver.get("https://www.cnki.net/")
            time.sleep(2)
        except Exception:
            pass
        
        # 使用CDP命令设置cookie
        for cookie in cookies:
            try:
                # CDP命令设置cookie
                driver.execute_cdp_cmd("Network.setCookie", {
                    "name": cookie.get("name"),
                    "value": cookie.get("value"),
                    "domain": cookie.get("domain", "cnki.net"),
                    "path": cookie.get("path", "/"),
                })
                print(f"Cookie设置成功: {cookie['name']}")
            except Exception as e:
                print(f"设置Cookie失败: {cookie.get('name')}, {e}")
                
        print(f"✅ 共导入 {len(cookies)} 个Cookie")
        
    except Exception as e:
        print(f"读取Cookie文件失败: {e}")


def wait_human_verification(driver: webdriver.Edge, seconds: int) -> None:
    WebDriverWait(driver, seconds).until(lambda d: "/verify" not in (d.current_url or ""))


def driver_get_with_retry(driver: webdriver.Edge, url: str, retries: int = 6) -> None:
    last_err: Exception | None = None
    for i in range(retries):
        try:
            driver.get(url)
            return
        except WebDriverException as e:
            last_err = e
            wait_s = min(60, 3 * (2**i))
            time.sleep(wait_s)
    if last_err is not None:
        raise last_err
    driver.get(url)


def try_click_reset(driver: webdriver.Edge) -> None:
    candidates = [
        '//a[contains(@class,"btn-reset")]',
        '//a[normalize-space(.)="重置条件"]',
    ]
    for xp in candidates:
        try:
            el = WebDriverWait(driver, 5).until(EC.presence_of_element_located((By.XPATH, xp)))
            driver.execute_script("arguments[0].click();", el)
            time.sleep(1)
            return
        except Exception:
            continue


def click_academic_journal(driver: webdriver.Edge) -> None:
    candidates = [
        '//a[@name="classify"]//span[normalize-space(.)="学术期刊"]/..',
        '//a[contains(@href, "/res/category/journal")]',
        '//span[normalize-space(.)="学术期刊"]/ancestor::a[1]',
    ]
    for xp in candidates:
        try:
            el = WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.XPATH, xp)))
            driver.execute_script("arguments[0].click();", el)
            time.sleep(2)
            return
        except Exception:
            continue


def set_first_field_to_author_affiliation(driver: webdriver.Edge) -> bool:
    try:
        dropdown = WebDriverWait(driver, 10).until(
            EC.presence_of_element_located((By.XPATH, '//*[@id="gradetxt"]/dd[1]//div[contains(@class,"sort reopt")]//span'))
        )
        driver.execute_script("arguments[0].click();", dropdown)
        time.sleep(1)
        af_item = WebDriverWait(driver, 5).until(
            EC.presence_of_element_located((By.XPATH, '//ul[contains(@class,"sort-list")]//a[@value="AF" or @data-value="AF" or normalize-space(.)="作者单位"]'))
        )
        driver.execute_script("arguments[0].click();", af_item)
        time.sleep(1)
        return True
    except Exception:
        return False


def fill_query_and_search(driver: webdriver.Edge, query: str) -> None:
    input_candidates = [
        '//input[@data-tipid="gradetxt-1"]',
        '//*[@id="gradetxt"]/dd[1]//input[@type="text"]',
    ]
    box = None
    for xp in input_candidates:
        try:
            box = WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.XPATH, xp)))
            break
        except Exception:
            continue
    if box is None:
        raise RuntimeError("找不到高级检索输入框")

    box.clear()
    box.send_keys(query)
    time.sleep(1)

    search_btn = WebDriverWait(driver, 10).until(
        EC.presence_of_element_located((By.XPATH, '//input[@class="btn-search" and @value="检索"]'))
    )
    driver.execute_script("arguments[0].click();", search_btn)


def wait_results_loaded(driver: webdriver.Edge) -> None:
    WebDriverWait(driver, 45).until(
        EC.presence_of_element_located((By.XPATH, '//*[@id="gridTable"] | //table[contains(@class,"result-table-list")]'))
    )


def set_per_page_50(driver: webdriver.Edge) -> None:
    try:
        per_page = WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.XPATH, '//*[@id="perPageDiv"]/div')))
        driver.execute_script("arguments[0].click();", per_page)
        time.sleep(1)
        fifty = WebDriverWait(driver, 10).until(EC.presence_of_element_located((By.XPATH, '//*[@id="perPageDiv"]//li[@data-val="50"]//a')))
        driver.execute_script("arguments[0].click();", fifty)
        time.sleep(3)
    except Exception:
        return


def get_current_page_num(driver: webdriver.Edge) -> int:
    try:
        cur = driver.find_element(By.CSS_SELECTOR, ".pages a.cur")
        v = cur.get_attribute("data-curpage") or cur.text
        return int(v)
    except Exception:
        return 1


def get_total_pages(driver: webdriver.Edge) -> int | None:
    try:
        mark = driver.find_element(By.CSS_SELECTOR, "span.countPageMark")
        txt = (mark.text or "").strip()
        if "/" in txt:
            _, total = txt.split("/", 1)
            total = total.strip()
            if total.isdigit():
                return int(total)
        data = mark.get_attribute("data-pagenum") or ""
        if data.isdigit():
            return int(data)
    except Exception:
        pass
    return None


def click_next_page(driver: webdriver.Edge) -> bool:
    candidates = [
        (By.ID, "PageNext"),
        (By.ID, "Page_next_top"),
        (By.XPATH, '//a[normalize-space(.)="下一页"]'),
    ]
    for by, value in candidates:
        try:
            el = driver.find_element(by, value)
            cls = el.get_attribute("class") or ""
            if "disable" in cls:
                return False
            driver.execute_script("arguments[0].click();", el)
            return True
        except Exception:
            continue
    return False


def parse_current_page_rows(driver: webdriver.Edge) -> list[dict]:
    rows = driver.find_elements(By.XPATH, '//table[contains(@class,"result-table-list")]/tbody/tr')
    parsed: list[dict] = []
    for row in rows:
        cells = row.find_elements(By.TAG_NAME, "td")
        title = ""
        url = ""
        cookie_name = ""
        try:
            a = row.find_element(By.XPATH, './/td[contains(@class,"name")]//a')
            title = (a.text or "").strip()
            url = a.get_attribute("href") or ""
        except Exception:
            pass
        try:
            cookie_name = row.find_element(By.CSS_SELECTOR, "input.cbItem").get_attribute("value") or ""
        except Exception:
            pass

        def cell_text(i: int) -> str:
            if i < len(cells):
                return (cells[i].text or "").strip()
            return ""

        parsed.append(
            {
                "seq": cell_text(0),
                "title": title,
                "url": url,
                "authors": cell_text(2),
                "source": cell_text(3),
                "publish_date": cell_text(4),
                "database": cell_text(5),
                "cited": cell_text(6),
                "downloads": cell_text(7),
                "cookie_name": cookie_name,
            }
        )
    return parsed


def append_rows(path: str, header: list[str], rows: list[dict]) -> None:
    ensure_dir(os.path.dirname(path))
    write_header = not os.path.exists(path) or os.path.getsize(path) == 0
    with open(path, "a", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=header)
        if write_header:
            w.writeheader()
        for r in rows:
            w.writerow(r)


def crawl_one_school(
    driver: webdriver.Edge,
    school: SchoolRow,
    out_dir: str,
    max_pages: int | None,
    resume: bool,
) -> str:
    school_dir = os.path.join(out_dir, sanitize_filename(school.name))
    ensure_dir(school_dir)
    out_file = os.path.join(school_dir, "results_all.csv")
    if resume and os.path.exists(out_file) and os.path.getsize(out_file) > 100:
        return out_file

    header = [
        "院校类别",
        "院校名称",
        "所在地区",
        "page",
        "seq",
        "title",
        "url",
        "authors",
        "source",
        "publish_date",
        "database",
        "cited",
        "downloads",
        "cookie_name",
    ]

    ok_field = set_first_field_to_author_affiliation(driver)
    if not ok_field:
        pass

    attempts = 0
    while True:
        try:
            fill_query_and_search(driver, school.name)
            wait_results_loaded(driver)
            set_per_page_50(driver)
            break
        except Exception as e:
            attempts += 1
            if attempts >= 4:
                raise e
            time.sleep(3 * attempts)
            try_click_reset(driver)

    page = 1
    total_pages = get_total_pages(driver)
    while True:
        page = get_current_page_num(driver)
        if max_pages is not None and page > max_pages:
            break
        if total_pages is not None and page > total_pages:
            break

        rows = parse_current_page_rows(driver)
        enriched = []
        for r in rows:
            rr = dict(r)
            rr["院校类别"] = school.category
            rr["院校名称"] = school.name
            rr["所在地区"] = school.region
            rr["page"] = page
            enriched.append(rr)
        append_rows(out_file, header, enriched)

        if total_pages is not None and page >= total_pages:
            break

        if not click_next_page(driver):
            break

        next_page = page + 1
        try:
            WebDriverWait(driver, 30).until(
                lambda d: (d.find_element(By.CSS_SELECTOR, ".pages a.cur").get_attribute("data-curpage") or "") == str(next_page)
            )
        except Exception:
            time.sleep(4)

    return out_file


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--schools-csv", default="schools.csv")
    parser.add_argument("--max-pages", type=int, default=None)
    parser.add_argument("--limit-schools", type=int, default=None)
    parser.add_argument("--verify-wait", type=int, default=300)
    parser.add_argument("--no-resume", action="store_true")
    args = parser.parse_args()

    project_dir = os.path.abspath(os.path.dirname(__file__))
    downloads_dir = os.path.join(project_dir, "downloads")
    ensure_dir(downloads_dir)
    schools_out_dir = os.path.join(downloads_dir, "schools")
    ensure_dir(schools_out_dir)

    schools = read_schools(os.path.join(project_dir, args.schools_csv))
    if args.limit_schools is not None:
        schools = schools[: args.limit_schools]

    resume = not args.no_resume
    adv_url = "https://kns.cnki.net/kns8/AdvSearch?dbcode=CFLS"

    driver = build_driver(downloads_dir)
    
    # 先尝试访问知网首页（即使失败也要尝试，让driver建立会话）
    try:
        print("正在初始化浏览器会话...")
        driver.get("https://www.cnki.net/")
        time.sleep(3)
    except Exception as e:
        print(f"初始化会话: {e}")
    
    # 设置登录Cookie
    set_cookies(driver)
    
    try:
        print("将打开知网高级检索页面；如出现安全验证，请在浏览器中手动完成。")
        print(f"安全验证等待时间: {args.verify_wait} 秒")
        print(f"待爬取院校数: {len(schools)}")

        driver_get_with_retry(driver, adv_url)
        wait_human_verification(driver, args.verify_wait)
        click_academic_journal(driver)

        for idx, s in enumerate(schools, start=1):
            school_dir = os.path.join(schools_out_dir, sanitize_filename(s.name))
            out_file_expected = os.path.join(school_dir, "results_all.csv")
            if resume and os.path.exists(out_file_expected) and os.path.getsize(out_file_expected) > 100:
                print(f"[{idx}/{len(schools)}] 跳过(已存在): {s.name}")
                continue

            try:
                print(f"[{idx}/{len(schools)}] 开始: {s.name}")
                wait_human_verification(driver, args.verify_wait)
                try_click_reset(driver)

                out_file = crawl_one_school(driver, s, schools_out_dir, args.max_pages, resume=resume)
                print(out_file)
            except Exception as e:
                p = os.path.join(schools_out_dir, sanitize_filename(s.name), "error_page.html")
                ensure_dir(os.path.dirname(p))
                with open(p, "w", encoding="utf-8") as f:
                    f.write(driver.page_source)
                print(f"[{idx}/{len(schools)}] 失败: {s.name} {type(e).__name__}")
    finally:
        driver.quit()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
