import { describe, expect, it } from "vitest";
import { isColor, isValidTransform, sanitizeBoardSvg } from "../../../src/kicad/board-svg.js";

describe("sanitizeBoardSvg", () => {
  it("removes scripts, foreign content, event attributes and external references, and prefixes ids", () => {
    const raw = `<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<?xml-stylesheet href="https://evil.example/style.css"?>
<!-- harmless comment -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 100 100" width="100mm" height="100mm" onload="alert(1)">
  <title>board layer</title>
  <desc>2026-01-01 export</desc>
  <g id="grp1" onclick="alert(2)" style="fill: url(https://evil.example/x); stroke: #ff0000">
    <path d="M 1 2 L 3 4" />
    <text x="1" y="2" font-size="1">R1 &amp; C1</text>
    <script>alert(3)</script>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">unsafe</div></foreignObject>
    <image xlink:href="https://evil.example/p.png" />
    <a href="javascript:alert(4)"><rect x="1" y="1" width="2" height="2" /></a>
    <use href="#grp1" />
    <style>svg { fill: red }</style>
  </g>
</svg>`;
    const clean = sanitizeBoardSvg(raw, "bri-F_Cu-", { x: 16, y: 11, w: 38, h: 28 });
    expect(clean).toBeDefined();
    expect(clean).toContain('<g id="bri-F_Cu-grp1"');
    expect(clean).toContain('<path d="M 1 2 L 3 4"');
    expect(clean).toContain("R1 &amp; C1");
    expect(clean).toContain('viewBox="16 11 38 28"');
    expect(clean).not.toMatch(
      /<script|foreignObject|<image|<use|<a |onload|onclick|href|xlink|url\(|javascript:|<!DOCTYPE|<xml-stylesheet|inkscape|<title|<desc|<style/iu,
    );
  });

  it("keeps every layer id distinct when given layer-specific prefixes", () => {
    const raw = '<svg viewBox="0 0 4 4"><g id="pad1"><path d="M 0 0 L 1 1"/></g></svg>';
    expect(sanitizeBoardSvg(raw, "bri-F_Cu-")).toContain('id="bri-F_Cu-pad1"');
    expect(sanitizeBoardSvg(raw, "bri-B_Cu-")).toContain('id="bri-B_Cu-pad1"');
  });

  it("formats negative zero and invalid-only styles", () => {
    const raw = '<svg viewBox="0 0 4 4"><g style="unknown: 1"><path d="M 0 0 L 1 1"/></g></svg>';
    const clean = sanitizeBoardSvg(raw, "p-", { x: -0.0001, y: 0, w: 2, h: 2 });
    expect(clean).toContain('viewBox="0 0 2 2"');
    expect(clean).not.toContain("style=");
  });

  it("accepts and rejects color values with a small table", () => {
    const valid = [
      "#abc",
      "#AABBCCDD",
      "none",
      "currentColor",
      "rgb(1, 2, 3)",
      "rgba(1, 2, 3, 0.5)",
      "rgb(50%, 0%, 10%)",
    ];
    for (const value of valid) expect(isColor(value), value).toBe(true);

    const invalid = [
      "",
      "#12",
      "#ggg",
      "rgb(1, 2, 3",
      "rgb(1, bad, 3)",
      "url(#x)",
      "red;fill:blue",
      "expression(alert(1))",
    ];
    for (const value of invalid) expect(isColor(value), value).toBe(false);
  });

  it("walks transforms with a small table", () => {
    const valid = ["", "translate(1, 2)", "translate(1 2) scale(2)", "matrix(1 0 0 1 0 0), rotate(90)", "skewX(10)"];
    for (const value of valid) expect(isValidTransform(value), value).toBe(true);

    const invalid = [
      "scale()",
      "translate(1, 2",
      "translate(1, 2) nope",
      "foo(1)",
      "translate(1) )",
      "translate(1,2)bad(3)",
    ];
    for (const value of invalid) expect(isValidTransform(value), value).toBe(false);
  });

  it("drops whitespace-only text nodes but keeps real labels", () => {
    const raw = `<svg viewBox="0 0 4 4">
      <g>
        <text x="1" y="2">U1</text>
      </g>
    </svg>`;
    const clean = sanitizeBoardSvg(raw, "bri-F_Cu-");
    expect(clean).toBeDefined();
    expect(clean).toContain(">U1<");
    expect(clean).not.toMatch(/>\s+\n\s+</u);
  });

  it("accepts valid transform lists and drops scale() without numbers", () => {
    const wrap = (transform: string) =>
      sanitizeBoardSvg(`<svg viewBox="0 0 4 4"><g transform="${transform}"><path d="M 0 0 L 1 1"/></g></svg>`, "p-");
    for (const transform of [
      "translate(1 2)",
      "matrix(1 0 0 1 0 0)",
      "scale(2)",
      "rotate(45)",
      "skewX(10)",
      "skewY(-5)",
      "translate(1,2) scale(2)",
      "",
    ]) {
      expect(wrap(transform)).toContain(`transform="${transform}"`);
    }
    for (const transform of [
      "scale()",
      "translate( )",
      "foo(1)",
      "translate(1)foo",
      "translate(1e)",
      "translate (1)",
      "translate(1))",
      "translate(calc(1))",
    ]) {
      expect(wrap(transform)).not.toContain("transform=");
    }
  });

  it("validates attributes, styles and path data", () => {
    const raw = `<svg viewBox="0,0 4 4" width="10mm" height="50%" version="1.1">
      <rect x="1e2" y=".5" width="2px" height="3" rx="1" ry="1" fill="rgb(1, 2, 3)" stroke="none"
        stroke-width="0.1" stroke-dasharray="none" stroke-linecap="round" stroke-linejoin="bevel"
        fill-rule="evenodd" opacity="0.5" fill-opacity="0.5" stroke-opacity="0.5"
        stroke-miterlimit="4" stroke-dashoffset="1mm" display="inline" visibility="visible" color="red"
        font-size="1em" textLength="4pt" lengthAdjust="spacing" font-family="'My Font', sans-serif"
        font-weight="bold" font-style="italic" text-anchor="middle"
        id="ok.id:1_-" custom="drop" />
      <polyline points="0,0 1,1 2 2" stroke-dasharray="1 2,3"
        style="fill: #ff0000; fill-rule: nonzero; stroke-linecap: butt; stroke-linejoin: miter; text-anchor: start; font-family: sans-serif; font-weight: bold; font-style: normal; display: inline; visibility: visible; paint-order: stroke; stroke-dasharray: 1 2; stroke-width: 2mm; opacity: 0.4; unknown: 1; fill: url(x); stroke: expression(1); empty: ; broken" />
      <path d="M 0 0 C 1 1 2 2 3 3 Z" />
      <svg xmlns="http://www.w3.org/2000/svg" />
    </svg>`;
    const clean = sanitizeBoardSvg(raw, "p-");
    expect(clean).toBeDefined();
    expect(clean).toContain('viewBox="0,0 4 4"');
    expect(clean).toContain('id="p-ok.id:1_-"');
    expect(clean).toContain('stroke-dasharray="1 2,3"');
    expect(clean).toContain("fill: #ff0000");
    expect(clean).toContain("paint-order: stroke");
    expect(clean).toContain('d="M 0 0 C 1 1 2 2 3 3 Z"');
    expect(clean).not.toContain("custom=");
    expect(clean).not.toContain("unknown");
    expect(clean).not.toContain("url(x)");
    expect(clean).not.toContain("expression");

    for (const attr of [
      'width="10foo"',
      'x="1..2"',
      'opacity="?"',
      'fill="url(#x)"',
      'stroke-linecap="flat"',
      'stroke-linejoin="sharp"',
      'fill-rule="bad"',
      'text-anchor="left"',
      'lengthAdjust="bad"',
      'font-family="bad{}"',
      'font-weight="bad{}"',
      'font-style="bad"',
      'display="bad{}"',
      'visibility="bad{}"',
      'version="v1"',
      'd="bad"',
      'd="M 1 1 !"',
      'points="1 2 bad"',
      'id="bad id"',
      'id="bad$id"',
      'xmlns="http://evil.example/svg"',
      'stroke-dasharray="bad"',
    ]) {
      const cleanAttr = sanitizeBoardSvg(`<svg viewBox="0 0 4 4"><g ${attr}><path d="M 0 0 L 1 1"/></g></svg>`, "p-");
      expect(cleanAttr).not.toContain(attr);
    }
  });

  it("handles unquoted attributes, entities, comments and doctype quoting", () => {
    const raw = `<!DOCTYPE svg [ <!ELEMENT svg ANY> ]><svg viewBox="0 0 4 4" width=4mm>
      <!-- comment with > and <tags> -->
      <text x="1" y="2">&lt;A&gt; &amp; &quot;B&quot; &apos;C&apos;</text>
    </svg>`;
    const clean = sanitizeBoardSvg(raw, "p-");
    expect(clean).toContain('width="4mm"');
    expect(clean).toContain(`&lt;A&gt; &amp; "B" 'C'`);
    expect(clean).not.toContain("comment");
  });

  it("rejects malformed documents and dangerous declarations", () => {
    const malformed = [
      "",
      "no markup",
      "<svg",
      '<svg viewBox="0 0 4 4"><g></svg>',
      '<svg viewBox="0 0 4 4"></g>',
      '<svg viewBox="0 0 4 4">',
      '<svg viewBox="0 0 4 4"/><svg viewBox="0 0 4 4"/>',
      '<foo viewBox="0 0 4 4"/>',
      '<?xml version="1.0"',
      "<!DOCTYPE svg",
      "<!-- unclosed",
      '<!DOCTYPE svg><![CDATA[data]]><svg viewBox="0 0 4 4"/>',
      '<!DOCTYPE svg><!ENTITY x "y"><svg viewBox="0 0 4 4"/>',
      '<!DOCTYPE svg><!UNKNOWN><svg viewBox="0 0 4 4"/>',
      '<svg viewBox="0 0 4 4" width=>',
      '<svg viewBox="0 0 4 4" /x>',
      '<svg viewBox="0 0 4 4" id="unterminated></svg>',
      '<svg viewBox="0 0 4 4"><g></g',
      `<svg viewBox="0 0 4 4">${"<g>".repeat(26)}${"</g>".repeat(26)}</svg>`,
      '<svg viewBox="0 0 1 1 1"/>',
      '<svg width="1mm"><path d="M 0 0"/></svg>',
      '<svg viewBox="0 0 4 4"><path d="M 0 0"/></svg>garbage',
    ];
    for (const raw of malformed) expect(sanitizeBoardSvg(raw, "p-")).toBeUndefined();
  });

  it("refuses output larger than the SVG limit", () => {
    const raw = `<svg viewBox="0 0 4 4"><text>${"a".repeat(4 * 1024 * 1024 + 16)}</text></svg>`;
    expect(sanitizeBoardSvg(raw, "p-")).toBeUndefined();
  });

  it("drops elements outside the allow-list and unknown attributes", () => {
    const raw = `<svg viewBox="0 0 4 4"><defs><path d="M 0 0 L 1 1"/></defs><unknown foo="1"/><g><circle cx="1" cy="1" r="1"/><ellipse cx="1" cy="1" rx="1" ry="1"/><line x1="0" y1="0" x2="1" y2="1"/><polygon points="0 0 1 1 2 2"/><tspan x="1">x</tspan></g></svg>`;
    const clean = sanitizeBoardSvg(raw, "p-");
    expect(clean).toBeDefined();
    expect(clean).not.toContain("unknown");
    expect(clean).toContain("<defs>");
    expect(clean).toContain("<circle");
    expect(clean).toContain("<ellipse");
    expect(clean).toContain("<line");
    expect(clean).toContain("<polygon");
    expect(clean).toContain("<tspan");
  });
});
