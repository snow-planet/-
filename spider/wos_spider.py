# -*- coding: utf-8 -*-

"""
File: WOS_spider.py
Author: Dramwig
Email: dramwig@outlook.com
Date: 2024-02-27
Version: 1.1

Description: This script uses Selenium and BeautifulSoup to scrape detailed paper information from Web of Science (WOS) website.
It first searches schools by Affiliation in Advanced Search, then enters each paper detail page,
extracts key information such as title, citation count, country, journal, etc., and saves the
collected data into a CSV file.
"""

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import SessionNotCreatedException, InvalidArgumentException
from bs4 import BeautifulSoup
import pandas as pd
import time
import os
from typing import Optional


ACTION_DELAY = 2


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


def _action_pause() -> None:
    time.sleep(ACTION_DELAY)


def _js_click_text(driver, text: str) -> bool:
    """通过JavaScript点击包含指定文本的元素"""
    try:
        script = f"""
        const elements = Array.from(document.querySelectorAll('*'));
        const target = elements.find(el => 
            el.textContent && el.textContent.trim().includes('{text}') && 
            (el.tagName === 'BUTTON' || el.tagName === 'A' || 
             el.closest('button') || el.closest('a'))
        );
        if (target) {{
            target.click();
            return true;
        }}
        return false;
        """
        return driver.execute_script(script)
    except Exception:
        return False


# 解析html
def parse_html(html):
    soup = BeautifulSoup(html, "html.parser")
    data_dict = {}
    index = 0

    try:
        containers = soup.find_all("div", class_="cdx-two-column-grid-container")
        for container in containers:
            labels = container.find_all(class_="cdx-grid-label")
            datas = container.find_all(class_="cdx-grid-data")
            if not labels:
                continue
            label = labels[0].get_text(strip=True)
            data_texts = [data.get_text(" ", strip=True) for data in datas]
            text = "\n".join([item for item in data_texts if item])
            data_dict[label] = text
    except Exception:
        print("解析容器失败")

    try:
        class_title = soup.find(class_="title text--large cdx-title")
        if class_title:
            data_dict["title"] = class_title.get_text(strip=True)
    except Exception:
        print("获取标题失败")

    try:
        class_authors = soup.find("div", class_="authors")
        if class_authors:
            data_dict["authors"] = class_authors.get_text(" ", strip=True)
    except Exception:
        pass

    try:
        class_citation = soup.find(class_="mat-tooltip-trigger medium-link-number link ng-star-inserted")
        data_dict["citation"] = class_citation.get_text(strip=True) if class_citation else "0"
    except Exception:
        data_dict["citation"] = "0"

    try:
        class_addresses = soup.find("span", class_="ng-star-inserted", id="FRAOrgTa-RepAddressFull-0")
        if class_addresses:
            data_dict["country"] = class_addresses.get_text(strip=True).split(",")[-1].strip()
    except Exception:
        print("获取国家失败")

    try:
        class_journal = soup.find(
            class_="mat-focus-indicator mat-tooltip-trigger font-size-14 summary-source-title-link remove-space no-left-padding mat-button mat-button-base mat-primary font-size-16 ng-star-inserted"
        )
        if class_journal:
            journal_text = class_journal.get_text(strip=True)
            data_dict["journal"] = journal_text
            data_dict["source"] = journal_text
    except Exception:
        print("获取期刊失败")

    try:
        input_box = soup.find(class_="wos-input-underline page-box")
        if input_box and input_box.get("aria-label"):
            index = int(input_box["aria-label"].split()[-1])
    except Exception:
        print("获取页码失败")

    return index, data_dict


def _default_chrome_user_data_dir():
    local_app_data = os.environ.get("LOCALAPPDATA")
    if not local_app_data:
        return None
    candidate = os.path.join(local_app_data, "Google", "Chrome", "User Data")
    return candidate if os.path.isdir(candidate) else None


def _default_edge_user_data_dir():
    local_app_data = os.environ.get("LOCALAPPDATA")
    if not local_app_data:
        return None
    candidate = os.path.join(local_app_data, "Microsoft", "Edge", "User Data")
    return candidate if os.path.isdir(candidate) else None


def _normalize_user_data_dir(user_data_dir_or_profile_path: Optional[str]) -> Optional[str]:
    if not user_data_dir_or_profile_path:
        return None
    normalized = os.path.normpath(user_data_dir_or_profile_path)
    base = os.path.basename(normalized).lower()
    if base == "default" or base.startswith("profile "):
        parent = os.path.dirname(normalized)
        return parent if parent else normalized
    return normalized


def _default_edge_binary():
    candidates = [
        os.path.join(os.environ.get("PROGRAMFILES(X86)", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
        os.path.join(os.environ.get("PROGRAMFILES", ""), "Microsoft", "Edge", "Application", "msedge.exe"),
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def _ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def _build_driver(
    *,
    browser: str,
    use_local_profile: bool,
    user_data_dir: Optional[str],
    profile_directory: str,
    debugger_address: Optional[str],
    headless: bool,
):
    browser = (browser or "chrome").lower().strip()
    user_data_dir = _normalize_user_data_dir(user_data_dir)
    debug = os.environ.get("WOS_DEBUG") == "1"

    if browser == "edge":
        project_dir = os.path.abspath(os.path.dirname(__file__))
        download_dir = os.path.join(project_dir, "downloads")
        _ensure_dir(download_dir)

        def build_options(target_user_data_dir: Optional[str], *, include_automation_experimental: bool) -> webdriver.EdgeOptions:
            opts = webdriver.EdgeOptions()
            if headless:
                opts.add_argument("--headless=new")
            opts.add_argument("--disable-blink-features=AutomationControlled")
            opts.add_argument("--disable-popup-blocking")
            try:
                opts.add_experimental_option(
                    "prefs",
                    {
                        "download.default_directory": download_dir,
                        "download.prompt_for_download": False,
                        "download.directory_upgrade": True,
                        "safebrowsing.enabled": True,
                        "profile.default_content_settings.popups": 0,
                    },
                )
            except Exception:
                pass
            if include_automation_experimental:
                opts.add_experimental_option("excludeSwitches", ["enable-automation"])
                opts.add_experimental_option("useAutomationExtension", False)
            if target_user_data_dir:
                opts.add_argument(f"--user-data-dir={target_user_data_dir}")
            return opts

        if debugger_address:
            options = build_options(None, include_automation_experimental=False)
            options.add_experimental_option("debuggerAddress", debugger_address)
            return webdriver.Edge(options=options)

        if use_local_profile:
            target_dir = user_data_dir or os.path.join(os.path.abspath(os.path.dirname(__file__)), "edge_profile")
        else:
            target_dir = os.path.join(os.path.abspath(os.path.dirname(__file__)), "edge_profile")

        if target_dir:
            _ensure_dir(target_dir)

        def start_edge_with_fallback(target: Optional[str]) -> webdriver.Edge:
            if debug:
                print(f"Edge user-data-dir: {target or '(none)'}", flush=True)
            try:
                return webdriver.Edge(options=build_options(target, include_automation_experimental=True))
            except InvalidArgumentException as e:
                msg = str(e)
                if "excludeSwitches" in msg or "useAutomationExtension" in msg:
                    return webdriver.Edge(options=build_options(target, include_automation_experimental=False))
                raise

        try:
            return start_edge_with_fallback(target_dir)
        except SessionNotCreatedException:
            project_dir = os.path.abspath(os.path.dirname(__file__))
            alt_dir = os.path.join(project_dir, f"edge_profile_{int(time.time())}")
            _ensure_dir(alt_dir)
            return start_edge_with_fallback(alt_dir)

    options = webdriver.ChromeOptions()
    if headless:
        options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--window-size=1920,1080")

    if debugger_address:
        options.add_experimental_option("debuggerAddress", debugger_address)
        return webdriver.Chrome(options=options)

    if use_local_profile:
        if user_data_dir:
            options.add_argument(f"--user-data-dir={user_data_dir}")
            options.add_argument(f"--profile-directory={profile_directory}")
        return webdriver.Chrome(options=options)

    chrome_user_data_dir = os.path.join(os.getcwd(), "chrome_profile")
    os.makedirs(chrome_user_data_dir, exist_ok=True)
    options.add_argument(f"--user-data-dir={chrome_user_data_dir}")
    options.add_argument(f"--profile-directory={profile_directory}")
    return webdriver.Chrome(options=options)


def _is_full_record_page(driver) -> bool:
    try:
        driver.find_element(By.ID, "FRAOrgTa-RepAddressFull-0")
        return True
    except Exception:
        return False


def _wait_for_full_record(driver, timeout: int):
    locators = [
        (By.ID, "FRAOrgTa-RepAddressFull-0"),
        (By.CSS_SELECTOR, ".title.text--large.cdx-title"),
        (By.CSS_SELECTOR, "div.cdx-two-column-grid-container"),
    ]
    last_error = None
    end_time = time.time() + timeout
    while time.time() < end_time:
        for by, value in locators:
            try:
                WebDriverWait(driver, 2).until(EC.visibility_of_element_located((by, value)))
                return
            except Exception as e:
                last_error = e
        time.sleep(0.5)
    raise last_error or TimeoutError("等待论文详情页超时")


def _configure_edge_runtime(driver) -> None:
    project_dir = os.path.abspath(os.path.dirname(__file__))
    download_dir = os.path.join(project_dir, "downloads")
    _ensure_dir(download_dir)

    def with_short_timeout(fn):
        executor = getattr(driver, "command_executor", None)
        client_config = getattr(executor, "_client_config", None) if executor else None
        old_timeout = getattr(client_config, "timeout", None) if client_config else None
        try:
            if client_config is not None and old_timeout is not None:
                client_config.timeout = 3
            return fn()
        finally:
            if client_config is not None and old_timeout is not None:
                client_config.timeout = old_timeout

    def try_cdp(cmd: str, params: dict) -> bool:
        try:
            with_short_timeout(lambda: driver.execute_cdp_cmd(cmd, params))
            return True
        except Exception:
            return False

    if not try_cdp("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": download_dir}):
        try_cdp("Page.setDownloadBehavior", {"behavior": "allow", "downloadPath": download_dir})

    try_cdp(
        "Page.addScriptToEvaluateOnNewDocument",
        {"source": "Object.defineProperty(navigator, 'webdriver', { get: () => undefined })"},
    )


def _enter_first_record_from_search(driver, timeout: int) -> bool:
    if _is_full_record_page(driver):
        return True

    candidates = [
        (By.CSS_SELECTOR, 'a[data-ta="summary-record-title-link"]'),
        (By.CSS_SELECTOR, "a.summary-title"),
        (By.CSS_SELECTOR, "app-summary-title a"),
        (By.XPATH, "(//a[contains(@href,'/full-record/') or contains(@href,'full-record')])[1]"),
        (By.XPATH, "(//a[contains(@href,'/wos/') and (contains(@href,'record') or contains(@href,'full'))])[1]"),
    ]

    def try_get_first_full_record_href() -> Optional[str]:
        script = """
        const anchors = Array.from(document.querySelectorAll('a[href]'));
        const hrefs = anchors.map(a => a.href || '').filter(Boolean);
        const preferred = hrefs.find(h => h.includes('/full-record/') || h.includes('full-record'));
        if (preferred) return preferred;
        const alt = hrefs.find(h => h.includes('/wos/') && (h.includes('record') || h.includes('full')));
        return alt || null;
        """
        try:
            href = driver.execute_script(script)
            if isinstance(href, str) and href.strip():
                return href.strip()
        except Exception:
            return None
        return None

    end_time = time.time() + timeout
    while time.time() < end_time:
        href = try_get_first_full_record_href()
        if href:
            try:
                driver.get(href)
                return True
            except Exception:
                pass

        for by, value in candidates:
            try:
                element = WebDriverWait(driver, 2).until(EC.element_to_be_clickable((by, value)))
                driver.execute_script("arguments[0].click();", element)
                return True
            except Exception:
                continue
        time.sleep(0.5)
    return False


def _click_next_record(driver, timeout: int, fallback_xpath: Optional[str] = None) -> bool:
    candidates = [
        (By.CSS_SELECTOR, 'button[data-ta="next-record"]'),
        (By.CSS_SELECTOR, 'button[aria-label*="Next"]'),
        (By.XPATH, "//button[contains(@aria-label,'Next') or contains(.,'Next') or contains(@aria-label,'下一') or contains(.,'下一')]")
    ]
    if fallback_xpath:
        candidates.append((By.XPATH, fallback_xpath))

    end_time = time.time() + timeout
    while time.time() < end_time:
        for by, value in candidates:
            try:
                element = WebDriverWait(driver, 2).until(EC.element_to_be_clickable((by, value)))
                element.click()
                _action_pause()
                return True
            except Exception:
                continue
        time.sleep(0.5)
    return False


def _safe_current_url(driver) -> str:
    try:
        return driver.current_url or ""
    except Exception:
        return ""


def load_school_names(csv_path: str) -> list[str]:
    df = pd.read_csv(csv_path)
    if df.empty:
        return []
    preferred_columns = ["School Name", "school_name", "name", "school", "院校名称"]
    school_col = next((col for col in preferred_columns if col in df.columns), df.columns[0])
    schools = df[school_col].dropna().astype(str).map(str.strip).tolist()
    return [school for school in schools if school and school.lower() != "nan"]


def _is_advanced_search_ready(driver) -> bool:
    try:
        tabs = driver.find_elements(
            By.XPATH,
            "//*[self::button or self::a or self::div or self::span][contains(normalize-space(.), 'FIELDED SEARCH')]",
        )
        return any(tab.is_displayed() for tab in tabs)
    except Exception:
        return False


def _click_advanced_search_entry(driver, timeout: int) -> bool:
    candidates = [
        (By.CSS_SELECTOR, "a[href*='advanced-search']"),
        (By.XPATH, "//a[contains(normalize-space(.), 'Advanced Search')]"),
        (By.XPATH, "//*[@role='tab' and contains(normalize-space(.), 'Advanced Search')]"),
        (By.XPATH, "//*[self::a or self::button or self::div or self::span][contains(normalize-space(.), 'Advanced Search')]"),
    ]

    end_time = time.time() + timeout
    while time.time() < end_time:
        for by, value in candidates:
            try:
                for element in driver.find_elements(by, value):
                    if not element.is_displayed():
                        continue
                    driver.execute_script("arguments[0].click();", element)
                    _action_pause()
                    return True
            except Exception:
                continue
        if _js_click_text(driver, "Advanced Search"):
            _action_pause()
            return True
        time.sleep(0.5)
    return False


def _go_to_advanced_search(driver, timeout: int, base_url: str) -> None:
    driver.get(base_url)
    _action_pause()
    WebDriverWait(driver, timeout).until(EC.presence_of_element_located((By.TAG_NAME, "body")))
    if _is_advanced_search_ready(driver):
        return
    if not _click_advanced_search_entry(driver, timeout=min(timeout, 15)):
        raise TimeoutError(f"Unable to open Advanced Search from {base_url}")
    end_time = time.time() + timeout
    while time.time() < end_time:
        if _is_advanced_search_ready(driver):
            return
        _action_pause()
    raise TimeoutError("Advanced Search did not become ready")


def _fielded_panel_ready(driver) -> bool:
    try:
        dropdowns = driver.find_elements(
            By.XPATH,
            "//button[normalize-space()='Topic' or normalize-space()='All Fields' or normalize-space()='Affiliation']"
            " | //*[@role='combobox' and (normalize-space()='Topic' or normalize-space()='All Fields' or normalize-space()='Affiliation')]",
        )
        inputs = driver.find_elements(
            By.XPATH,
            "//input[@type='text' and not(contains(@placeholder, 'Search within results'))]",
        )
        return any(el.is_displayed() for el in dropdowns) and any(el.is_displayed() and el.is_enabled() for el in inputs)
    except Exception:
        return False


def _ensure_fielded_search_tab(driver, timeout: int) -> None:
    end_time = time.time() + timeout
    while time.time() < end_time:
        if _fielded_panel_ready(driver):
            return
        try:
            tabs = driver.find_elements(
                By.XPATH,
                "//*[@role='tab'][normalize-space(.)='FIELDED SEARCH']"
                " | //*[self::button or self::a or self::div or self::span][contains(normalize-space(.), 'FIELDED SEARCH')]",
            )
            for tab in tabs:
                if not tab.is_displayed():
                    continue
                driver.execute_script("arguments[0].click();", tab)
                _action_pause()
                if _fielded_panel_ready(driver):
                    return
        except Exception:
            pass
        if _js_click_text(driver, "FIELDED SEARCH"):
            _action_pause()
            if _fielded_panel_ready(driver):
                return
        _action_pause()
    raise TimeoutError("Unable to switch to FIELDED SEARCH")


def _find_field_dropdown(driver):
    try:
        candidates = driver.find_elements(
            By.XPATH,
            "//button[normalize-space()='Topic' or normalize-space()='All Fields' or normalize-space()='Affiliation']"
            " | //*[@role='combobox' and (normalize-space()='Topic' or normalize-space()='All Fields' or normalize-space()='Affiliation')]",
        )
        for element in candidates:
            if element.is_displayed() and element.is_enabled():
                return element
    except Exception:
        pass
    return None


def _find_advanced_search_input(driver):
    dropdown = _find_field_dropdown(driver)
    if dropdown is not None:
        try:
            element = driver.execute_script(
                """
                const dropdown = arguments[0];
                const isVisible = (el) => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
                const isBadInput = (el) => {
                  if (!el) return true;
                  if (!isVisible(el)) return true;
                  if (el.disabled || el.readOnly) return true;
                  const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
                  if (placeholder.includes('search within results')) return true;
                  if (el.closest('.cdk-overlay-container, [role=\"listbox\"], [role=\"dialog\"], mat-option')) return true;
                  return false;
                };
                const containers = [
                  dropdown.closest('form'),
                  dropdown.parentElement,
                  dropdown.closest('app-input-route'),
                  document.body
                ].filter(Boolean);
                for (const container of containers) {
                  const inputs = Array.from(container.querySelectorAll('input[type=\"text\"], textarea'));
                  for (const input of inputs) {
                    if (!isBadInput(input)) return input;
                  }
                }
                return null;
                """,
                dropdown,
            )
            if element is not None:
                return element
        except Exception:
            pass

    try:
        xpath_candidates = [
            "//input[contains(@placeholder, 'Johns Hopkins University') or contains(@placeholder, 'Example:')]",
            "(//button[normalize-space()='Affiliation' or normalize-space()='Topic' or normalize-space()='All Fields']/following::input[@type='text'][1])[1]",
            "(//*[@role='combobox' and (normalize-space()='Affiliation' or normalize-space()='Topic' or normalize-space()='All Fields')]/following::input[@type='text'][1])[1]",
            "//input[@type='text' and not(contains(@placeholder, 'Search within results'))]",
        ]
        for xpath in xpath_candidates:
            candidates = driver.find_elements(By.XPATH, xpath)
            for element in candidates:
                if element.is_displayed() and element.is_enabled():
                    return element
    except Exception:
        pass
    return None


def _select_affiliation_field(driver, timeout: int) -> None:
    _ensure_fielded_search_tab(driver, timeout=min(timeout, 15))
    end_time = time.time() + timeout
    while time.time() < end_time:
        dropdown = _find_field_dropdown(driver)
        if dropdown is None:
            _action_pause()
            continue
        current_text = ((dropdown.text or "") + " " + (dropdown.get_attribute("aria-label") or "")).lower()
        if "affiliation" in current_text:
            return
        try:
            driver.execute_script("arguments[0].click();", dropdown)
            _action_pause()
            options = driver.find_elements(
                By.XPATH,
                "//*[@role='option' and contains(., 'Affiliation')]"
                " | //mat-option[contains(., 'Affiliation')]"
                " | //*[contains(@class, 'option') and contains(., 'Affiliation')]",
            )
            for option in options:
                if option.is_displayed():
                    driver.execute_script("arguments[0].click();", option)
                    _action_pause()
                    return
        except Exception:
            pass
        _action_pause()
    raise TimeoutError("Unable to select Affiliation field")


def _fill_affiliation_input(driver, school_name: str, timeout: int) -> None:
    _ensure_fielded_search_tab(driver, timeout=min(timeout, 15))
    end_time = time.time() + timeout
    last_log = 0.0
    while time.time() < end_time:
        input_box = _find_advanced_search_input(driver)
        if input_box is None:
            if time.time() - last_log >= 5:
                print(f"[{school_name}] 仍未找到主输入框", flush=True)
                last_log = time.time()
            _action_pause()
            continue
        try:
            placeholder = input_box.get_attribute("placeholder") or ""
            print(f"[{school_name}] 已找到输入框，placeholder={placeholder!r}", flush=True)
            driver.execute_script("arguments[0].click();", input_box)
            _action_pause()
            input_box.send_keys(Keys.CONTROL, "a")
            _action_pause()
            input_box.send_keys(Keys.DELETE)
            _action_pause()
            input_box.send_keys(school_name)
            _action_pause()
            input_box.send_keys(Keys.ENTER)
            _action_pause()
            input_box.send_keys(Keys.ESCAPE)
            _action_pause()
            print(f"[{school_name}] 已输入院校名称", flush=True)
            return
        except Exception:
            try:
                print(f"[{school_name}] send_keys 失败，尝试 JS 回填", flush=True)
                driver.execute_script(
                    """
                    const el = arguments[0];
                    const value = arguments[1];
                    el.focus();
                    el.value = value;
                    el.dispatchEvent(new Event('input', {bubbles: true}));
                    el.dispatchEvent(new Event('change', {bubbles: true}));
                    """,
                    input_box,
                    school_name,
                )
                _action_pause()
                print(f"[{school_name}] 已通过 JS 输入院校名称", flush=True)
                return
            except Exception:
                _action_pause()
    raise TimeoutError(f"Unable to input school name: {school_name}")


def _submit_advanced_search(driver, timeout: int) -> None:
    _ensure_fielded_search_tab(driver, timeout=min(timeout, 15))
    end_time = time.time() + timeout
    while time.time() < end_time:
        try:
            buttons = driver.find_elements(By.XPATH, "//button[contains(., 'Search') or contains(@aria-label, 'Search')]")
            for button in buttons:
                if not (button.is_displayed() and button.is_enabled()):
                    continue
                label = ((button.text or "") + " " + (button.get_attribute("aria-label") or "")).lower()
                if any(flag in label for flag in ["alert", "alerts", "saved", "history"]):
                    continue
                driver.execute_script("arguments[0].click();", button)
                _action_pause()
                return
        except Exception:
            pass
        _action_pause()
    raise TimeoutError("Unable to click Search button")


def _wait_for_search_results(driver, timeout: int) -> str:
    result_selectors = [
        (By.CSS_SELECTOR, 'a[data-ta="summary-record-title-link"]'),
        (By.CSS_SELECTOR, "app-summary-title a"),
        (By.XPATH, "//app-summary-record//a"),
    ]
    no_result_phrases = ["no results found", "0 results", "no records found", "search results (0)"]

    end_time = time.time() + timeout
    last_log = 0.0
    while time.time() < end_time:
        current_url = _safe_current_url(driver)
        if "/summary/" in current_url:
            print(f"已进入结果页: {current_url}", flush=True)
            return "results"

        for by, value in result_selectors:
            try:
                elements = driver.find_elements(by, value)
                if any(element.is_displayed() for element in elements):
                    print(f"已识别到结果列表元素: {value}", flush=True)
                    return "results"
            except Exception:
                continue
        try:
            html = driver.page_source.lower()
            if any(phrase in html for phrase in no_result_phrases):
                print("检索无结果", flush=True)
                return "no_results"
        except Exception:
            pass

        if time.time() - last_log >= 5:
            print(f"等待结果页中... 当前URL: {current_url or '<空>'}", flush=True)
            last_log = time.time()
        time.sleep(1)
    return "timeout"


def _search_school(driver, school_name: str, timeout: int, base_url: str) -> str:
    print(f"[{school_name}] 进入高级检索页", flush=True)
    _go_to_advanced_search(driver, timeout=timeout, base_url=base_url)
    print(f"[{school_name}] 切换到 FIELDED SEARCH", flush=True)
    _ensure_fielded_search_tab(driver, timeout=timeout)
    print(f"[{school_name}] 选择 Affiliation", flush=True)
    _select_affiliation_field(driver, timeout=timeout)
    print(f"[{school_name}] 输入院校名称", flush=True)
    _fill_affiliation_input(driver, school_name=school_name, timeout=timeout)
    print(f"[{school_name}] 点击 Search", flush=True)
    _submit_advanced_search(driver, timeout=timeout)
    _action_pause()
    print(f"[{school_name}] 开始等待结果页", flush=True)
    return _wait_for_search_results(driver, timeout=timeout)


import sys
import argparse

def main(args=None):
    if args is None:
        args = sys.argv[1:]
    
    parser = argparse.ArgumentParser(description='WOS爬虫')
    parser.add_argument('school_csv', help='学校列表CSV文件路径')
    parser.add_argument('max_papers', type=int, help='最大爬取论文数')
    parser.add_argument('output_csv', help='输出CSV文件路径')
    parser.add_argument('--headless', action='store_true', help='无头模式')
    parser.add_argument('--debug', action='store_true', help='调试模式')
    parser.add_argument('--browser', default='edge', choices=['edge', 'chrome'], help='浏览器类型')
    parser.add_argument('--timeout', type=int, default=600, help='超时时间(秒)')
    
    parsed_args = parser.parse_args(args)
    
    wos_search_url = r"https://www.webofscience.com/wos/woscc/basic-search"
    school_csv_path = parsed_args.school_csv
    papers_need = parsed_args.max_papers
    file_path = parsed_args.output_csv
    wait_time = parsed_args.timeout
    pause_time = ACTION_DELAY
    headless = parsed_args.headless

    browser = parsed_args.browser
    use_local_profile = True
    browser_profile_directory = os.environ.get("EDGE_PROFILE_DIRECTORY", "Default")
    browser_user_data_dir = os.environ.get("EDGE_USER_DATA_DIR") or os.environ.get("EDGE_PROFILE_PATH")
    browser_debugger_address = os.environ.get("EDGE_DEBUGGER_ADDRESS")
    edge_binary = os.environ.get("EDGE_BINARY") or _default_edge_binary()
    
    if parsed_args.debug:
        os.environ['WOS_DEBUG'] = '1'

    xpath_nextpaper = '/html/body/app-wos/main/div/div/div[2]/div/div/div[2]/app-input-route/app-full-record-home/div[1]/app-page-controls/div/form/div/button[2]'
    df = pd.DataFrame()

    resume_from_csv = False
    processed = 0
    if resume_from_csv and os.path.exists(file_path):
        df = pd.read_csv(file_path, index_col=0)
        processed = len(df)
        print(f"读取已有 CSV，当前已抓取 {processed} 条记录")

    school_names = load_school_names(school_csv_path)
    if not school_names:
        raise ValueError(f"未从 {school_csv_path} 读取到任何院校名称")

    try:
print("正在启动浏览器...", flush=True)
        driver = _build_driver(
            browser=browser,
            use_local_profile=use_local_profile,
            user_data_dir=browser_user_data_dir,
            profile_directory=browser_profile_directory,
            debugger_address=browser_debugger_address,
            headless=headless,
        )
        if browser == "edge" and os.environ.get("WOS_ENABLE_CDP") == "1":
            try:
                _configure_edge_runtime(driver)
            except Exception:
                pass
    except SessionNotCreatedException:
        print("启动浏览器失败。如果本机 Edge 正在占用同一个用户配置，请先关闭相关 Edge 窗口后重试。", flush=True)
        if browser == "edge" and not browser_debugger_address and edge_binary:
            normalized_dir = _normalize_user_data_dir(browser_user_data_dir) or ""
            print("建议改用连接现有 Edge 会话的方式：", flush=True)
            print(f'1) 先运行（PowerShell）: "{edge_binary}" --remote-debugging-port=9222 --user-data-dir="{normalized_dir}" --profile-directory={browser_profile_directory}', flush=True)
            print("2) 再运行脚本前设置: EDGE_DEBUGGER_ADDRESS=127.0.0.1:9222", flush=True)
        else:
            print("或者先手动用远程调试模式启动 Edge，再设置环境变量 EDGE_DEBUGGER_ADDRESS=127.0.0.1:9222", flush=True)
        raise
    except Exception:
        print("启动浏览器失败。如果本机 Edge 正在占用同一个用户配置，请先关闭相关 Edge 窗口后重试。", flush=True)
        print("或者先手动用远程调试模式启动 Edge，再设置环境变量 EDGE_DEBUGGER_ADDRESS=127.0.0.1:9222", flush=True)
        raise

    if browser_debugger_address:
        print(f"已连接到现有浏览器会话: {browser_debugger_address}", flush=True)
    else:
        print(f"已启动浏览器: {browser}，会话配置: {browser_user_data_dir or '默认(未指定)'} / {browser_profile_directory}", flush=True)
        if os.environ.get("WOS_DRIVER_SMOKE") == "1":
            driver.quit()
            raise SystemExit(0)

    try:
        for school_name in school_names:
            if processed >= papers_need:
                print("达到抓取上限，任务结束")
                break

            print(f"[{school_name}] 开始检索")
            try:
                search_status = _search_school(
                    driver,
                    school_name=school_name,
                    timeout=wait_time,
                    base_url=wos_search_url,
                )
            except Exception as exc:
                print(f"[{school_name}] 检索失败: {exc}")
                continue

            if search_status == "no_results":
                print(f"[{school_name}] 检索无结果")
                _action_pause()
                continue

            if search_status == "timeout":
                print(f"[{school_name}] 检索结果页等待超时，当前URL: {_safe_current_url(driver)}")
                _action_pause()
                continue

            auto_entered = _enter_first_record_from_search(driver, timeout=wait_time)
            if not auto_entered:
                print(f"[{school_name}] 未能从搜索页自动进入论文详情页")
                _action_pause()
                continue

            while processed < papers_need:
                print(f"[{school_name}] 正在处理第 {processed + 1} 条记录")
                try:
                    _wait_for_full_record(driver, timeout=wait_time)
                except Exception:
                    print(f"[{school_name}] 等待详情页超时，当前URL: {_safe_current_url(driver)}")
                    break

                html = driver.page_source
                record_no, data = parse_html(html)

                if record_no == 0 and not data.get("title"):
                    print(f"[{school_name}] 页面解析失败，保存 HTML 以便调试")
                    with open(f"debug_page_{processed + 1}.html", "w", encoding="utf-8") as f:
                        f.write(html)

                data["school_name"] = school_name
                row_index = f"Row_{school_name}_{record_no or (processed + 1)}"
                if row_index in df.index:
                    df.loc[row_index] = pd.Series(data, name=row_index)
                else:
                    df = pd.concat([df, pd.DataFrame([data], index=[row_index])])
                df.to_csv(file_path, index=True)

                processed += 1
                if processed >= papers_need:
                    break

                if not _click_next_record(driver, timeout=10, fallback_xpath=xpath_nextpaper):
                    print(f"[{school_name}] 未找到下一篇按钮，切换到下一个院校")
                    _action_pause()
                    break

time.sleep(pause_time)
    finally:
        driver.quit()
    
    print(f"爬虫任务完成，共抓取 {processed} 条记录")
    print(f"结果已保存至: {file_path}")

if __name__ == "__main__":
    main()
