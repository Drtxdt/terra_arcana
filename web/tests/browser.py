"""Run with python tests/browser.py [--channel msedge] after installing Playwright Chromium."""
import argparse
import json
import math
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from threading import Thread
from urllib.parse import unquote_plus, urlsplit

from playwright.sync_api import expect, sync_playwright

QUESTION = "我该怎样调整实习方向？"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


@contextmanager
def serve():
    root = Path(__file__).resolve().parents[1] / "public"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(root))) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/sandbox/"
        finally:
            server.shutdown()
            thread.join()


def open_table(page, url, spread):
    response = page.goto(url)
    assert response and response.ok
    expect(page.locator("#act")).to_be_enabled()
    page.locator("#spread-select").select_option(spread)


def shown_slots(page, count):
    slots = page.locator("#slots .slot")
    expect(slots).to_have_count(count)
    assert slots.evaluate_all("""slots => {
        const table = document.querySelector('#table').getBoundingClientRect();
        return slots.every(slot => {
            return [slot, slot.querySelector('span')].every(el => {
                const r = el.getBoundingClientRect();
                return r.width > 5 && r.height > 5 &&
                r.left >= table.left - 1 && r.right <= table.right + 1 &&
                r.top >= table.top - 1 && r.bottom <= table.bottom + 1;
            });
        });
    }"""), f"A slot fell outside the table in the {count}-card spread"
    conflicts = slots.evaluate_all("""slots => {
        const labels = slots.map(slot => slot.querySelector('span'));
        const obstacles = [...slots, ...labels, ...document.querySelectorAll('.piece .lift')];
        return labels.filter(label => {
            const a = label.getBoundingClientRect();
            return obstacles.some(other => {
                if (label === other) return false;
                const b = other.getBoundingClientRect();
                return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            });
        }).map(label => label.textContent);
    }""")
    assert not conflicts, f"Obscured captions: {conflicts}"
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")


def check_spread_layouts(page, url):
    open_table(page, url, "one")
    layouts = {"one": 1, "time": 3, "guidance": 3, "relationship": 3, "decision": 5,
               "route": 6, "horseshoe": 7, "eight": 8, "celtic": 10}
    page.emulate_media(reduced_motion="reduce")
    for spread, count in layouts.items():
        page.locator("#spread-select").select_option(spread)
        shown_slots(page, count)
        select_phase(page, skip=False)
        shown_slots(page, count)
        for _ in range(count):
            page.locator("#act").click()
            shown_slots(page, count)
        page.locator("#act").click()
        expect(page.locator(".revealed")).to_have_count(count)
        shown_slots(page, count)
        page.reload()
        expect(page.locator("#act")).to_be_enabled()
    page.emulate_media(reduced_motion="reduce" if page.viewport_size["width"] == 320 else "no-preference")


def select_phase(page, skip):
    page.locator("#act").click()
    if skip:
        page.get_by_role("button", name="跳过洗牌").click()
    expect(page.locator(".selectable[tabindex='0']")).to_be_visible()


def performance_sample(page):
    return page.evaluate("""async () => {
        const times = [];
        let previous;
        await new Promise(resolve => {
            function frame(now) {
                if (previous !== undefined) times.push(now - previous);
                previous = now;
                if (times.length === 90) return resolve();
                // Route wheel input through the same handler used by trackpads.
                document.querySelector('#table').dispatchEvent(new WheelEvent('wheel', {
                    deltaX: times.length < 45 ? 5 : -5, cancelable: true, bubbles: true
                }));
                requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
        });
        return times;
    }""")


def report_frames(label, times):
    gaps = sorted(times)
    print(label, "RAF (ms):", json.dumps({
        "samples": len(gaps), "median": round(median(gaps), 2),
        "p95": round(gaps[math.ceil(.95 * len(gaps)) - 1], 2),
        "max": round(max(gaps), 2)
    }))


def desktop(page, url):
    open_table(page, url, "guidance")
    select_phase(page, skip=True)
    active = page.locator(".selectable[tabindex='0']")
    active.focus()
    original = active.get_attribute("data-card")
    page.keyboard.press("ArrowRight")
    assert active.get_attribute("data-card") != original
    active.focus()
    # Escape while a physical pointer is held must return the card to the fan.
    active.scroll_into_view_if_needed()
    point = active.bounding_box()
    x, y = point["x"] + point["width"] / 2, point["y"] + point["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y - 80, steps=5)
    page.keyboard.press("Escape")
    page.mouse.up()
    expect(page.locator("[data-placed]")).to_have_count(0)
    active.focus()
    selected = active.get_attribute("data-card")
    page.keyboard.press("Enter")
    picked = page.locator("[data-placed]")
    expect(picked).to_have_count(1)
    assert picked.get_attribute("data-card") == selected
    # A duplicate activation of the same DOM node must be idempotent.
    picked.dispatch_event("click", {"detail": 0})
    expect(picked).to_have_count(1)
    expect(page.locator("#act")).to_be_enabled()
    active.hover()
    point = active.bounding_box()
    x, y = point["x"] + point["width"] / 2, point["y"] + point["height"] / 2
    selected = active.get_attribute("data-card")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y - 90, steps=8)
    page.mouse.up()
    expect(picked).to_have_count(2)
    assert page.locator('[data-placed="1"]').get_attribute("data-card") == selected
    expect(page.locator("#act")).to_be_enabled()
    report_frames("1200x860 headless wheel", performance_sample(page))
    page.reload()
    expect(picked).to_have_count(0)
    expect(page.get_by_role("button", name="洗牌", exact=True)).to_be_enabled()


def mobile(page, url, spread, count):
    open_table(page, url, spread)
    shown_slots(page, count)
    page.locator("#question").fill(QUESTION)
    select_phase(page, skip=False)
    active = page.locator(".selectable[tabindex='0']")
    initial = active.get_attribute("data-card")
    point = active.bounding_box()
    x, y = point["x"] + point["width"] / 2, point["y"] + point["height"] / 2
    session = page.context.new_cdp_session(page)
    try:
        page.evaluate("""() => {
            window.touchIntervals = [];
            let previous;
            function sample(now) {
                if (previous !== undefined) window.touchIntervals.push(now - previous);
                previous = now;
                if (window.touchIntervals.length < 90) requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        }""")
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for distance in range(4, 85, 4):
            session.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x - distance, "y": y}]})
        session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    finally:
        session.detach()
    expect(active).not_to_have_attribute("data-card", initial)
    expect(page.locator("[data-placed]")).to_have_count(0)
    page.wait_for_function("window.touchIntervals.length === 90")
    report_frames(f"{page.viewport_size['width']}px headless touch emulation",
                  page.evaluate("window.touchIntervals"))
    for i in range(count):
        current = page.locator(".selectable[tabindex='0']")
        card_id = current.get_attribute("data-card")
        current.tap()
        picked = page.locator("[data-placed]")
        expect(picked).to_have_count(i + 1)
        assert page.locator(f'[data-placed="{i}"]').get_attribute("data-card") == card_id
    shown_slots(page, count)
    ids = picked.evaluate_all("els => els.map(el => el.dataset.card)")
    assert len(set(ids)) == count
    page.locator("#act").tap()
    expect(page.locator(".revealed")).to_have_count(count)
    expect(page.locator("#reading")).to_be_visible()
    assert len(page.locator("#reading").inner_text().strip()) > 20
    page.reload()
    expect(page.locator("#question")).to_have_value("")
    expect(page.locator("[data-placed]")).to_have_count(0)


def compare_openings(browser, url):
    results = []
    for skip in (True, False):
        page = browser.new_page()
        try:
            # Deterministic input for this pair of test sessions only.
            page.add_init_script("""{
                let state = 42;
                crypto.getRandomValues = words => {
                    for (let i = 0; i < words.length; i++) {
                        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
                        words[i] = state;
                    }
                    return words;
                };
            }""")
            open_table(page, url, "time")
            select_phase(page, skip)
            for count in range(1, 4):
                page.locator("#act").click()
                expect(page.locator("[data-placed]")).to_have_count(count)
            page.locator("#act").click()
            expect(page.locator(".revealed")).to_have_count(3)
            results.append(page.locator("[data-placed]").evaluate_all("""els =>
                els.sort((a,b) => a.dataset.placed - b.dataset.placed)
                   .map(el => [el.dataset.card, el.classList.contains('reverse')])
            """))
        finally:
            page.close()
    assert results[0] == results[1], "Skipping the opening changed cards or orientations"
    print("PASS skipped and animated openings preserve the same seeded draw")


def offline_reading(browser, check_request, errors):
    context = browser.new_context(reduced_motion="reduce")
    try:
        context.on("request", check_request)
        page = context.new_page()
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        # Shut the origin down after saving, including for service-worker fetches.
        with serve() as url:
            open_table(page, url, "one")
            page.locator("#help").click()
            page.locator("#offline").click()
            expect(page.locator("#offline-status")).to_contain_text("已保存", timeout=60000)
            page.wait_for_function("navigator.serviceWorker.controller !== null")
        context.set_offline(True)
        response = page.reload()
        assert response and response.ok and response.from_service_worker
        expect(page.locator("#act")).to_be_enabled()
        page.locator("#spread-select").select_option("one")
        page.locator("#question").fill(QUESTION)
        select_phase(page, skip=False)
        page.locator("#act").click()
        expect(page.locator("[data-placed]")).to_have_count(1)
        page.locator("#act").click()
        expect(page.locator("#reading details").filter(has_text="牌义依据")).to_have_count(1)
        before = page.locator("[data-placed]").get_attribute("data-card")
        expect(page.locator("#reading article p").first).to_be_visible()
        page.get_by_role("button", name="简要解读").click()
        expect(page.locator("#reading article details")).to_have_count(0)
        page.get_by_role("button", name="深入解读").click()
        expect(page.locator("#reading article details")).to_have_count(1)
        assert page.locator("[data-placed]").get_attribute("data-card") == before
        page.locator("#reading article summary").click()
        expect(page.locator("#reading blockquote")).to_be_visible()
        expect(page.locator("#reading a[href*='creativecommons.org']")).to_have_count(2)
        assert page.locator(".front img").evaluate("img => img.complete && img.naturalWidth > 0")
        page.locator("#atlas").click()
        expect(page.locator("#library")).to_be_visible()
        expect(page.locator("#catalog-list option")).to_have_count(78)
        page.locator("#catalog-list").select_option("MA09")
        expect(page.locator("#entry")).to_contain_text("隐者")
        expect(page.locator("#entry")).to_contain_text("正位")
        expect(page.locator("#entry")).to_contain_text("逆位")
        assert len(page.locator("#entry").inner_text()) > 80
        print("PASS offline reload, draw, reveal, reading and 78-card atlas with origin stopped")
    finally:
        context.close()


def run(channel):
    with serve() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel)
        failures = []

        def check_request(req):
            if urlsplit(req.url).hostname not in {"127.0.0.1", None}:
                failures.append(f"external request {req.method}")
            if QUESTION in unquote_plus(req.url + (req.post_data or "")):
                failures.append("private question included in a request")

        for width, height, spread, count in [(1200, 860, "guidance", 3),
                                              (390, 844, "eight", 8),
                                              (320, 690, "celtic", 10)]:
            phone = width < 600
            ctx = browser.new_context(viewport={"width": width, "height": height},
                                      has_touch=phone, is_mobile=phone,
                                      reduced_motion="reduce" if width == 320 else "no-preference")
            page = ctx.new_page()
            page.on("pageerror", lambda exc: failures.append(str(exc)))
            page.on("request", check_request)
            try:
                check_spread_layouts(page, url)
                if phone:
                    mobile(page, url, spread, count)
                else:
                    desktop(page, url)
                print(f"PASS {width}x{height} {spread}")
            finally:
                ctx.close()
        compare_openings(browser, url)
        offline_reading(browser, check_request, failures)
        browser.close()
        assert not failures, failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", help="Installed Chromium channel, for example msedge")
    run(parser.parse_args().channel)
