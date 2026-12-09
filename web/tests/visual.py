"""Deterministic UI captures and comparison with human-reviewable image references."""
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[2]
REFERENCES = ROOT / "docs" / "visual-review"
ACTUAL = ROOT / "output" / "review" / "observatory"
ART = ROOT / "web" / "public" / "sandbox" / "assets" / "cards"
SEEDED_SHUFFLE = """{
    let state = 42;
    crypto.getRandomValues = words => {
        for (let i = 0; i < words.length; i++) {
            state = (Math.imul(1664525, state) + 1013904223) >>> 0;
            words[i] = state;
        }
        return words;
    };
}"""


def image_difference(actual, reference, grid):
    reduced = [im.convert("RGB").resize(grid, Image.Resampling.BOX) for im in (actual, reference)]
    delta = ImageChops.difference(*reduced)
    mean = sum(ImageStat.Stat(delta).mean) / 3
    # Keep a separate limit on large local changes which a page-wide average could hide.
    changed = sum(max(rgb) > 36 for rgb in delta.getdata()) / (grid[0] * grid[1])
    return mean, changed


def check_art(locator, source, inverted=False, interior=False):
    image = Image.open(BytesIO(locator.screenshot(animations="disabled")))
    reference = Image.open(ART / source)
    if inverted:
        reference = reference.transpose(Image.Transpose.ROTATE_180)
    if interior:
        # Ignore the border, focus ring and intentionally overlapping adjacent fan cards.
        def centre(im):
            w, h = im.size
            return im.crop((w//4, h//4, 3*w//4, 3*h//4))
        image, reference = centre(image), centre(reference)
    # The central patch on the smallest phone is only 56 pixels wide.
    grid = (16,24) if interior else (32,48)
    mean, changed = image_difference(image, reference, grid)
    assert mean < 7 and changed < .08, (source, "art cropped, hidden or in wrong orientation", mean, changed)


def compare_snapshots(browser, url, record=False):
    ACTUAL.mkdir(parents=True, exist_ok=True)
    if record:
        REFERENCES.mkdir(parents=True, exist_ok=True)

    def capture(page, name, full=False):
        page.evaluate("document.fonts.ready")
        path = ACTUAL / (name + ".png")
        page.screenshot(path=str(path), full_page=full, animations="disabled", caret="hide")
        current = Image.open(path)
        baseline = REFERENCES / (name + ".webp")
        if record:
            current.save(baseline, lossless=True, method=5)
            return
        with Image.open(baseline) as reference:
            assert current.width == reference.width
            assert abs(current.height - reference.height) <= 50, (name, current.size, reference.size)
            # Broad colour regions tolerate OS-specific Chinese glyphs and antialiasing.
            mean, changed = image_difference(current, reference, (48,36))
            assert mean < 8 and changed < .10, (name, "visual mismatch", round(mean,2), round(changed,3), str(path))

    for width, height in [(1280,840), (375,812), (390,844), (768,1024)]:
        phone = width < 600
        page = browser.new_page(viewport={"width":width, "height":height}, device_scale_factor=1,
                                has_touch=phone, is_mobile=phone, reduced_motion="reduce")
        try:
            page.add_init_script(SEEDED_SHUFFLE)
            page.goto(url)
            act = page.locator("#act")
            expect(act).to_be_enabled()
            if width == 768:
                page.locator("#atlas").click()
                page.locator("#suit-filter").select_option("swords")
                page.locator("#catalog-list").select_option("SW10")
                pic = page.locator("#entry img")
                pic.evaluate("img=>img.decode()")
                check_art(pic, "SW10.webp")
                capture(page, "tablet-atlas")
                continue
            select = page.locator("#spread-select")
            select.select_option("celtic" if width == 390 else "time")
            if width == 1280:
                select.click()
                capture(page, "desktop-menu")
                page.keyboard.press("Escape")
            page.locator("#question").fill("学期快结束了，复习时间该怎样分配？")
            act.click()
            count = 10 if width == 390 else 3
            for i in range(count):
                if i == 2 and width != 390:
                    page.mouse.move(1,1)
                    focused = page.locator(".selectable[tabindex='0'] .back")
                    check_art(focused, "back.png", interior=True)
                    page.evaluate("scrollTo(0,0)")
                    capture(page, "phone-draw" if phone else "desktop-draw", full=phone)
                act.click()
            act.click()
            expect(page.locator(".revealed")).to_have_count(count)
            if width == 390:
                page.locator("#map-panel summary").click()
                page.locator("#spread-map button").nth(1).click()
                page.locator("#table").evaluate("el=>el.scrollIntoView({block:'start'})")
                capture(page, "phone-celtic")
                continue
            if width == 1280:
                page.evaluate("scrollTo(0,0)")
                capture(page, "desktop-spread")
            page.locator(".chapters button").nth(1).click()
            pic = page.locator(".folio img")
            pic.evaluate("img=>img.decode()")
            check_art(pic, pic.get_attribute("src").split("/")[-1], "inverted" in (pic.get_attribute("class") or "").split())
            page.locator("#reading > h3").evaluate("el=>el.scrollIntoView({block:'start'})")
            capture(page, "phone-reading" if phone else "desktop-reading")
        finally:
            page.close()
    print("RECORDED visual references" if record else "PASS eight visual references and original-art comparisons")
