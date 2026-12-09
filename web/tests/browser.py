"""Run with python tests/browser.py [--channel msedge] after installing Playwright Chromium."""
import argparse
import json
import math
import re
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from threading import Thread
from urllib.parse import unquote_plus, urlsplit

from playwright.sync_api import expect, sync_playwright
from visual import compare_snapshots, SEEDED_SHUFFLE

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
    expect(page.locator("#slots .slot")).to_have_count(count)
    violations = page.evaluate("""() => {
        const canvas = document.querySelector('#surface').getBoundingClientRect();
        const slots = [...document.querySelectorAll('.slot:not([hidden])')];
        const labels = slots.map(slot => slot.querySelector('span'));
        const cards = [...document.querySelectorAll('.piece:not([hidden]) .lift')];
        const errors = [];
        for (const element of [...slots, ...labels]) {
            const r = element.getBoundingClientRect();
            if (r.width < 12 || r.height < 12 || r.left < canvas.left - 1 || r.right > canvas.right + 1 ||
                r.top < canvas.top - 1 || r.bottom > canvas.bottom + 1) errors.push('clipped: ' + element.textContent);
        }
        for (const label of labels) {
            const a = label.getBoundingClientRect();
            for (const other of [...slots, ...labels, ...cards]) {
                if (label === other) continue;
                const b = other.getBoundingClientRect();
                if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
                    errors.push('covered: ' + label.textContent);
            }
        }
        if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('page overflows');
        return errors;
    }""")
    assert not violations, violations


def visible_position(page, index):
    """The card and the caption can both be read without moving the canvas again."""
    ok = page.locator(f'[data-placed="{index}"]').evaluate("""el => {
        const port = document.querySelector('#viewport'), v = port.getBoundingClientRect();
        const slot = document.querySelectorAll('.slot')[Number(el.dataset.placed)];
        return [el, slot.querySelector('span')].every(node => {
            const r = node.getBoundingClientRect();
            return r.left >= v.left-1 && r.right <= v.left+port.clientWidth+1 &&
                   r.top >= v.top-1 && r.bottom <= v.top+port.clientHeight+1;
        });
    }""")
    assert ok, f"Position {index + 1} is clipped in the viewport"

def pan_canvas(page, phone):
    port = page.locator("#viewport")
    port.evaluate("p=>p.scrollTo(0,0)")
    port.scroll_into_view_if_needed()
    bounds = port.bounding_box()
    x, y = bounds["x"] + bounds["width"]/2, bounds["y"] + bounds["height"]/2
    if phone:
        cdp = page.context.new_cdp_session(page)
        try:
            cdp.send("Input.dispatchTouchEvent", {"type":"touchStart", "touchPoints":[{"x":x, "y":y}]})
            for step in (15,30,45,60):
                cdp.send("Input.dispatchTouchEvent", {"type":"touchMove", "touchPoints":[{"x":x-step/2, "y":y-step}]})
            cdp.send("Input.dispatchTouchEvent", {"type":"touchEnd", "touchPoints":[]})
        finally:
            cdp.detach()
    else:
        page.mouse.move(x,y)
        page.mouse.wheel(0,120)
    page.wait_for_function("document.querySelector('#viewport').scrollTop > 5")


def check_spread_layouts(page, url):
    open_table(page, url, "one")
    layouts = {"one": 1, "time": 3, "guidance": 3, "relationship": 3, "decision": 5,
               "route": 6, "horseshoe": 7, "eight": 8, "celtic": 10}
    page.emulate_media(reduced_motion="reduce")
    width = page.viewport_size["width"]
    phone = width < 600
    measured = {}
    for spread, count in layouts.items():
        page.locator("#spread-select").select_option(spread)
        expect(page.locator(".slot:visible")).to_have_count(1)
        shown_slots(page, count)
        select_phase(page, skip=False)
        fan = page.locator(".selectable[tabindex='0']").bounding_box()["width"]
        assert (110 <= fan <= 140) if phone else (150 <= fan <= 181), (width, fan)
        shown_slots(page, count)
        act = page.locator("#act")
        for drawn in range(1, count + 1):
            act.click()
            shown_slots(page, count)
            if drawn < count:
                assert 1 <= page.locator(".slot:visible").count() <= drawn + 1
                expect(page.locator(".slot.next")).to_have_count(1)
        expect(page.locator("#table.exhibiting")).to_be_visible()
        expect(page.locator(".slot:visible")).to_have_count(count)
        sizes = page.locator("[data-placed]").evaluate_all("nodes=>nodes.map(e=>e.getBoundingClientRect().width)")
        assert min(sizes) >= (140 if phone else 150), (width, spread, sizes)
        if count == 3:
            assert min(sizes) >= (160 if phone else 184)
        measured[spread] = round(min(sizes), 1)
        if count > 1:
            page.locator("#map-panel summary").click()
            buttons = page.locator("#spread-map button")
            for i in range(count):
                buttons.nth(i).click()
                visible_position(page, i)
            expect(page.locator("#next-slot")).to_be_disabled()
            page.locator("#prev-slot").click()
            visible_position(page, count - 2)
            page.locator("#map-panel summary").click()
        if spread == "celtic":
            port = page.locator("#viewport")
            assert port.evaluate("p=>p.scrollHeight > p.clientHeight")
            if phone:
                assert port.evaluate("p=>p.scrollWidth > p.clientWidth")
            pan_canvas(page, phone)
            page.locator("#map-panel summary").click()
            page.locator("#spread-map button").first.click()
            visible_position(page, 0)
            first = page.locator('[data-placed="0"]')
            first.click()
            expect(first).to_have_class(re.compile(r"\brevealed\b"))
            first.click()
            expect(page.locator("#zoom")).to_be_visible()
            page.keyboard.press("Escape")
        act.click()
        expect(page.locator(".revealed")).to_have_count(count)
        shown_slots(page, count)
        expect(page.locator(".reading-modes [data-mode=deep]")).to_have_attribute("aria-pressed", "true")
        chapters = page.locator(".chapters button")
        expect(chapters).to_have_count(count)
        for i in range(count):
            chapters.nth(i).click()
            row = page.locator(f'[data-placed="{i}"]')
            art = page.locator(".folio img")
            assert row.get_attribute("data-card") in art.get_attribute("src")
            assert ("reverse" in row.get_attribute("class").split()) == ("inverted" in (art.get_attribute("class") or "").split())
            expect(page.locator(".folio article details")).to_have_count(1)
        art.evaluate("img=>img.decode()")
        read_width = art.bounding_box()["width"]
        assert read_width >= (170 if phone else 205), (width, read_width)
        page.locator(".folio figure button").click()
        zoom = page.locator("#large img")
        zoom.evaluate("img=>img.decode()")
        box = zoom.bounding_box()
        assert box["height"] >= page.viewport_size["height"] * (.54 if phone else .62), box
        assert zoom.evaluate("img=>Math.abs(img.clientWidth/img.clientHeight - img.naturalWidth/img.naturalHeight)<.012")
        page.keyboard.press("Escape")
        page.locator("#restart").click()
    print(f"MEASURE {width} fan={fan:.1f} spread={json.dumps(measured)} reader={read_width:.1f} zoom={box['height']:.1f}")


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
    report_frames(f"{page.viewport_size['width']}px headless wheel", performance_sample(page))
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
    active.scroll_into_view_if_needed()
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
    expect(page.locator("#table.exhibiting")).to_be_visible()
    # Fan retreat and transfer are intentionally transient overlaps during the last deal.
    page.locator("[data-placed]").first.wait_for(state="visible")
    page.wait_for_function("document.querySelectorAll('#pieces .piece').length === document.querySelectorAll('[data-placed]').length")
    page.locator("[data-placed]").evaluate_all("els => Promise.all(els.flatMap(e=>e.getAnimations().map(a=>a.finished)))")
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
            page.add_init_script(SEEDED_SHUFFLE)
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


def check_pickers(page, url, phone):
    open_table(page, url, "one")
    spread = page.locator("#spread-select")
    if phone:
        spread.tap()
    else:
        spread.click()
    styled = not phone and spread.evaluate("e=>getComputedStyle(e).appearance === 'base-select'")
    if styled:
        page.get_by_role("option", name="罗德岛航线").click()
        expect(spread).to_have_value("route")
        spread.click()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(spread).to_have_value("horseshoe" if styled else "time")
    page.locator("#atlas").click()
    suit = page.locator("#suit-filter")
    if phone:
        suit.tap()
    else:
        suit.click()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(suit).to_have_value("major")
    cards = page.locator("#catalog-list")
    expect(cards.locator("option")).to_have_count(22)
    if phone:
        cards.tap()
    else:
        cards.click()
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(cards).to_have_value("MA01")
    expect(page.locator("#entry h3")).to_contain_text("魔术师")
    page.keyboard.press("Escape")
    expect(page.locator("#library")).not_to_be_visible()


def run(channel, record_snapshots, visual_only):
    with serve() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel)
        failures = []

        def check_request(req):
            if urlsplit(req.url).hostname not in {"127.0.0.1", None}:
                failures.append(f"external request {req.method}")
            if QUESTION in unquote_plus(req.url + (req.post_data or "")):
                failures.append("private question included in a request")

        compare_snapshots(browser, url, record_snapshots)
        if visual_only:
            browser.close()
            return
        for width, height in [(320,690), (375,812), (390,844), (768,1024), (1280,840), (1440,900)]:
            phone = width < 600
            ctx = browser.new_context(viewport={"width": width, "height": height},
                                      has_touch=phone, is_mobile=phone,
                                      reduced_motion="reduce" if width == 320 else "no-preference")
            page = ctx.new_page()
            page.on("pageerror", lambda exc: failures.append(str(exc)))
            page.on("request", check_request)
            try:
                check_spread_layouts(page, url)
                check_pickers(page, url, phone)
                page.emulate_media(reduced_motion="reduce" if width == 320 else "no-preference")
                if width in (320,390):
                    mobile(page, url, "celtic" if width == 320 else "eight", 10 if width == 320 else 8)
                elif width == 1280:
                    desktop(page, url)
                print(f"PASS {width}x{height} nine spreads")
            finally:
                ctx.close()
        compare_openings(browser, url)
        offline_reading(browser, check_request, failures)
        browser.close()
        assert not failures, failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", help="Installed Chromium channel, for example msedge")
    parser.add_argument("--record-snapshots", action="store_true", help="Replace the reviewed visual references")
    parser.add_argument("--visual-only", action="store_true", help="Run only the deterministic screenshot checks")
    args = parser.parse_args()
    run(args.channel, args.record_snapshots, args.visual_only)
