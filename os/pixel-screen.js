/*
 * Render the graphics of the 749px-wide HTML document as a native bitmap
 * and resample them without interpolation. All text stays in the visible,
 * normally-scaled HTML layer, preserving native links and text selection.
 * No screenshot service or third-party code is involved.
 */
(function () {
    "use strict";
    var width = 749, baseHeight = 574;
    var page = document.getElementById("page-wrap");
    var space = document.getElementById("scale-space");
    var root = document.documentElement;
    var native = document.createElement("canvas");
    var screen = document.createElement("canvas");
    var source, target;
    try {
        source = native.getContext("2d");
        target = screen.getContext("2d");
    } catch (e) {}
    var ready = false, nativeValid = false;
    var graphicVersion = 0, paintedVersion = -1;
    var backgrounds = {};

    screen.id = "pixel-screen";
    screen.setAttribute("aria-hidden", "true");
    screen.style.display = "none";
    space.appendChild(screen);

    // Only hide the original graphical elements when the canvas is ready.
    // If Canvas fails or the screen is enormous, the intact HTML graphics
    // remain visible instead. The live text is never hidden.
    function showBitmapGraphics(visible) {
        screen.style.display = visible ? "block" : "none";
        space.classList.toggle("bitmap-graphics", visible);
    }

    function alignLabels() {
        var labels = page.getElementsByClassName("label-text");
        for (var i = 0; i < labels.length; i++) {
            var label = labels[i], box = label.parentNode;
            box.style.position = "relative";
            label.style.position = "absolute";
            label.style.top = "0px";
            label.style.left = Math.floor((box.clientWidth - label.offsetWidth) / 2) + "px";
        }
    }

    // Continuous width fit: do not quantize the enlargement factor to 1x, 2x, etc.
    // Only the *destination raster dimensions* are rounded to whole device
    // pixels, so the page moves smoothly between arbitrary zoom levels.
    function fit() {
        var vw = (document.compatMode === "BackCompat" ? document.body.clientWidth : root.clientWidth) || window.innerWidth;
        var dpr = window.devicePixelRatio || 1;
        // Width alone determines magnification, clamped between 100% and 200%.
        // The complete 749px-wide document scrolls horizontally in a narrower
        // viewport; above 200% the document stays centered at its maximum size.
        // Its height never limits the scale.
        var scale = Math.min(2, Math.max(1, vw / width));
        if (!isFinite(scale) || scale <= 0) scale = 1;
        var nativeHeight = Math.max(baseHeight, page.offsetHeight);
        var pixelWidth = Math.max(1, scale === 1 ? Math.round(width * dpr) :
                                  Math.floor(width * scale * dpr + 0.000001));
        var pixelHeight = Math.max(1, Math.round(nativeHeight * scale * dpr));
        // At 100% the live document is exactly its native CSS-pixel size,
        // including on screens with a fractional device pixel ratio.
        var cssWidth = scale === 1 ? width : Math.max(width, pixelWidth / dpr);
        var cssHeight = scale === 1 ? nativeHeight : Math.min(nativeHeight * 2, Math.max(nativeHeight, pixelHeight / dpr));

        space.classList.add("scaled");
        space.style.width = cssWidth + "px";
        space.style.height = cssHeight + "px";
        // Snap the output origin to the physical-pixel grid; no browser
        // compositing filter should be needed for the output canvas.
        space.style.marginLeft = (Math.max(0, Math.floor((vw * dpr - pixelWidth) / 2)) / dpr) + "px";
        space.style.marginRight = "auto";
        // Use the same destination rectangle for the underlying interactive
        // HTML and the screen, to keep link hit areas aligned at every zoom.
        page.style.transform = "scale(" + (cssWidth / width) + "," + (cssHeight / nativeHeight) + ")";
        alignLabels();

        if (!nativeValid || native.height !== nativeHeight ||
            !target || pixelWidth * pixelHeight > 16000000 ||
            pixelWidth > 8192 || pixelHeight > 8192) {
            showBitmapGraphics(false);
            return;
        }

        try {
            if (screen.width !== pixelWidth || screen.height !== pixelHeight ||
                paintedVersion !== graphicVersion) {
                screen.width = pixelWidth;
                screen.height = pixelHeight;
                // Setting canvas.width/height resets the context state.
                // Disable interpolation *after* allocating the destination.
                target.imageSmoothingEnabled = false;
                target.clearRect(0, 0, pixelWidth, pixelHeight);
                target.drawImage(native, 0, 0, pixelWidth, pixelHeight);
                paintedVersion = graphicVersion;
            }
            screen.style.width = cssWidth + "px";
            screen.style.height = cssHeight + "px";
            showBitmapGraphics(true);
        } catch (e) {
            showBitmapGraphics(false);
        }
    }

    function nativeRect(node, origin) {
        var rect = node.getBoundingClientRect();
        return {
            x: Math.round(rect.left - origin.left),
            y: Math.round(rect.top - origin.top),
            w: Math.round(rect.right - origin.left) - Math.round(rect.left - origin.left),
            h: Math.round(rect.bottom - origin.top) - Math.round(rect.top - origin.top)
        };
    }

    // Walk the graphics at their actual native HTML coordinates. Text nodes
    // are deliberately skipped: the browser paints them above this canvas.
    function paintElement(element, origin) {
        var style = window.getComputedStyle(element);
        if (style.display === "none" || style.visibility === "hidden") return;

        if (element.id === "title-banner" || element.classList.contains("nav-label")) {
            var box = nativeRect(element, origin);
            var image = element.id === "title-banner" ? backgrounds.banner : backgrounds.button;
            source.drawImage(image, box.x, box.y);
        }
        if (element.classList.contains("abstract")) {
            var a = nativeRect(element, origin);
            source.fillStyle = "#dddddd";
            source.fillRect(a.x, a.y, a.w, a.h);
            source.fillStyle = "#888888";
            source.fillRect(a.x, a.y, a.w, 1);
            source.fillRect(a.x, a.y, 1, a.h);
            source.fillStyle = "#ffffff";
            source.fillRect(a.x + 1, a.y + a.h - 1, a.w - 1, 1);
            source.fillRect(a.x + a.w - 1, a.y + 1, 1, a.h - 1);
        }
        if (element.tagName === "IMG") {
            // The owl stays visible as a live animation above the graphic canvas.
            if (element.id === "where-owl") return;
            var img = nativeRect(element, origin);
            if (element.complete && element.naturalWidth && img.w && img.h)
                source.drawImage(element, img.x, img.y, img.w, img.h);
            return;
        }
        for (var child = element.firstChild; child; child = child.nextSibling) {
            if (child.nodeType === 1) paintElement(child, origin);
        }
    }

    function renderNative() {
        if (!ready) return;
        nativeValid = false;
        // Measure untransformed DOM coordinates so there is absolutely no
        // dependence on the zoom level when rasterizing the source screen.
        var oldTransform = page.style.transform;
        page.style.transform = "none";
        try {
            alignLabels();
            native.width = width;
            native.height = Math.max(baseHeight, page.offsetHeight);
            source.imageSmoothingEnabled = false;
            source.fillStyle = "#cccccc";
            source.fillRect(0, 0, native.width, native.height);
            var origin = page.getBoundingClientRect();
            paintElement(page, origin);
            nativeValid = true;
            graphicVersion++;
        } catch (err) {
            // Fall back to the real scaled HTML, never a blank screen.
            nativeValid = false;
            showBitmapGraphics(false);
            if (window.console) console.warn("Native pixel renderer fallback:", err);
        } finally {
            page.style.transform = oldTransform;
        }
    }

    function refresh() {
        renderNative();
        fit();
    }
    window.fitRetroPage = refresh;

    function imageReady(image) {
        if (image.complete && image.naturalWidth) return Promise.resolve(image);
        return new Promise(function (resolve, reject) {
            image.addEventListener("load", function () { resolve(image); }, { once: true });
            image.addEventListener("error", reject, { once: true });
            if (image.complete && !image.naturalWidth) reject(new Error("Image unavailable"));
        });
    }

    // Keep the original HTML usable before the bitmap is ready and when
    // scripting is unavailable. Render once after native resources load;
    // subsequent window resizes only resample that cached bitmap.
    function initializeRaster() {
        if (!source || !target || !window.Promise) return;
        var images = [];
        backgrounds.banner = new Image();
        backgrounds.button = new Image();
        backgrounds.banner.src = "os/OSBanner.gif";
        backgrounds.button.src = "os/OSButton.gif";
        images.push(backgrounds.banner, backgrounds.button);
        var existing = page.getElementsByTagName("img");
        for (var i = 0; i < existing.length; i++) images.push(existing[i]);
        var resources = images.map(imageReady);
        // Rebuild the graphic sheet once the two actual webfont faces have
        // settled, since their glyph widths can change HTML line wrapping.
        if (document.fonts && document.fonts.load) {
            resources.push(document.fonts.load('8px "Pixel Arial 11"').catch(function () {}));
            resources.push(document.fonts.load('bold 8px "Pixel Arial 11"').catch(function () {}));
        }
        if (document.fonts && document.fonts.ready)
            resources.push(document.fonts.ready);
        Promise.all(resources).then(function () {
            ready = true;
            refresh();
        }).catch(function () {
            ready = false;
            showBitmapGraphics(false);
            fit();
        });
    }

    // The original publication behavior remains available in the real DOM.
    var abstracts = page.getElementsByClassName("abstract");
    var toggles = page.getElementsByClassName("article-toggle");
    var linked = window.location.hash.substring(1);
    for (var a = 0; a < abstracts.length; a++)
        abstracts[a].style.display = abstracts[a].id === linked ? "block" : "none";
    for (var t = 0; t < toggles.length; t++)
        toggles[t].setAttribute("aria-expanded", toggles[t].getAttribute("aria-controls") === linked ? "true" : "false");

    // Links, focus outlines and selection remain entirely native HTML;
    // there is no need to repaint the bitmap when a text link is focused.
    window.addEventListener("resize", fit);
    if (window.ResizeObserver) {
        var observedWidth = -1;
        var widthObserver = new ResizeObserver(function () {
            var available = (document.compatMode === "BackCompat" ? document.body.clientWidth : root.clientWidth) || window.innerWidth;
            if (available !== observedWidth) {
                observedWidth = available;
                fit();
            }
        });
        widthObserver.observe(document.body);
    }
    window.addEventListener("load", refresh);
    if (window.matchMedia) {
        var resolutionQuery;
        function watchResolution() {
            if (resolutionQuery && resolutionQuery.removeEventListener)
                resolutionQuery.removeEventListener("change", watchResolution);
            resolutionQuery = window.matchMedia("(resolution: " + (window.devicePixelRatio || 1) + "dppx)");
            if (resolutionQuery.addEventListener)
                resolutionQuery.addEventListener("change", watchResolution);
            fit();
        }
        watchResolution();
    }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    initializeRaster();
})();

function toggleAbstract(abstractId, trigger) {
    var abstract = document.getElementById(abstractId);
    var open = abstract.style.display !== "none";
    abstract.style.display = open ? "none" : "block";
    trigger.setAttribute("aria-expanded", open ? "false" : "true");
    if (window.fitRetroPage) {
        window.fitRetroPage();
        if (window.requestAnimationFrame) window.requestAnimationFrame(window.fitRetroPage);
    }
    return false;
}




