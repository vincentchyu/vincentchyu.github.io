window.GalleryMetadata = (() => {
    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function cleanDisplayFilename(filename) {
        return String(filename || "")
            .replace(/\.(jpg|jpeg|png|webp)$/i, "")
            .replace(/(_ps|_nx|_edit)+$/gi, "")
            .replace(/_edit_/gi, "_");
    }

    function formatExposureShoulder(exif) {
        const focal = exif.FocalLength ? String(exif.FocalLength).replace(/\s*mm/i, "") + "mm" : "--";
        const apertureRaw = exif.FNumber || exif.Aperture;
        const aperture = apertureRaw ? `f/${apertureRaw}` : "--";
        const shutter = exif.ExposureTime || exif.ShutterSpeed || "--";
        const iso = exif.ISO ? String(exif.ISO) : "--";
        return [
            {label: "焦距", value: focal},
            {label: "光圈", value: aperture},
            {label: "快门", value: shutter},
            {label: "ISO", value: iso},
        ];
    }

    function buildMetadataInnerHtml(exif, filename, rootSubject, alt) {
        const rating = exif.Rating || 0;
        const tags = extractTags(exif, rootSubject);
        const shoulderCells = formatExposureShoulder(exif);
        const deviceInfo = extractDeviceInfo(exif);
        const shootingMode = extractShootingMode(exif);
        const gpsLocation = extractGPSLocation(exif);
        const displayTitle = cleanDisplayFilename(filename);

        const cameraText = [exif.Make, exif.Model].filter(Boolean).join(" ").trim();
        const lensText = exif.LensModel || exif.Lens || "";

        return `
    <div class="metadata-sheet-grabber" aria-hidden="true"><span></span></div>

    <div class="metadata-header">
      <div class="metadata-filename">${escapeHtml(displayTitle)}</div>

      ${
        cameraText || lensText
            ? `
      <div class="metadata-gear-badge">
        ${cameraText ? `<div class="metadata-gear-camera">${escapeHtml(cameraText)}</div>` : ""}
        ${lensText ? `<div class="metadata-gear-lens">${escapeHtml(lensText)}</div>` : ""}
      </div>
      `
            : ""
    }

      <div class="metadata-shoulder-bar" aria-label="曝光参数">
        ${shoulderCells
            .map(
                (cell) => `
          <div class="metadata-shoulder-cell">
            <span class="metadata-shoulder-label">${escapeHtml(cell.label)}</span>
            <span class="metadata-shoulder-value">${escapeHtml(cell.value)}</span>
          </div>
        `
            )
            .join("")}
      </div>

      ${
        rating > 0
            ? `
      <div class="metadata-rating">
        <span class="metadata-rating-label">评分</span>
        <span class="metadata-stars" aria-label="评分 ${escapeHtml(rating)} 星（满分 5 星）">
          ${renderStarRating(rating)}
        </span>
      </div>
      `
            : ""
    }

      ${
        tags.length > 0
            ? `
      <div class="metadata-tags">
        <span class="metadata-tags-label">标签</span>
        <span class="metadata-tags-content">
          ${tags.map((tag) => `<span class="metadata-tag">${escapeHtml(tag)}</span>`).join("")}
        </span>
      </div>
      `
            : ""
    }

      ${
        alt
            ? `
      <div class="metadata-alt">
        <span class="metadata-alt-label">作者注释</span>
        <div class="metadata-alt-content">${escapeHtml(alt)}</div>
      </div>
      `
            : ""
    }
    </div>

    ${
        gpsLocation.length > 0
            ? `
    <div class="metadata-section">
      <div class="metadata-section-title">位置信息</div>
      ${gpsLocation
            .map(
                (loc) => `
        <div class="metadata-row">
          <span class="metadata-row-label">${escapeHtml(loc.label)}</span>
          <span class="metadata-row-value metadata-mono">${escapeHtml(loc.value)}</span>
        </div>
      `
            )
            .join("")}
    </div>
    `
            : ""
    }

    ${
        deviceInfo.length > 0
            ? `
    <div class="metadata-section">
      <div class="metadata-section-title">器材规格</div>
      ${deviceInfo
            .map(
                (info) => `
        <div class="metadata-row">
          <span class="metadata-row-label">${escapeHtml(info.label)}</span>
          <span class="metadata-row-value">${escapeHtml(info.value)}</span>
        </div>
      `
            )
            .join("")}
    </div>
    `
            : ""
    }

    ${
        shootingMode.length > 0
            ? `
    <div class="metadata-section">
      <div class="metadata-section-title">拍摄模式</div>
      ${shootingMode
            .map(
                (mode) => `
        <div class="metadata-row">
          <span class="metadata-row-label">${escapeHtml(mode.label)}</span>
          <span class="metadata-row-value">${escapeHtml(mode.value)}</span>
        </div>
      `
            )
            .join("")}
    </div>
    `
            : ""
    }

    <div class="metadata-copyright">© 2026 VINCENT CHYU PHOTOGRAPHY · ALL RIGHTS RESERVED</div>
  `;
    }

    function createMetadataPanel(exif, filename, rootSubject, alt) {
        const panel = document.createElement("div");
        panel.className = "fancybox__metadata";
        panel.setAttribute("role", "region");
        panel.setAttribute("aria-label", "照片 EXIF 元数据");
        panel.innerHTML = buildMetadataInnerHtml(exif || {}, filename, rootSubject, alt);
        return panel;
    }

    function updateMetadataPanel(panel, exif, filename, rootSubject, alt) {
        if (!panel) return null;
        panel.innerHTML = buildMetadataInnerHtml(exif || {}, filename, rootSubject, alt);
        panel.scrollTop = 0;
        return panel;
    }

    function renderStarRating(rating) {
        const maxStars = 5;
        let stars = "";
        for (let i = 1; i <= maxStars; i++) {
            if (i <= rating) {
                stars += '<span class="metadata-star" aria-hidden="true">★</span>';
            } else {
                stars += '<span class="metadata-star empty" aria-hidden="true">★</span>';
            }
        }
        return stars;
    }

    function extractTags(exif, rootSubject) {
        const tags = [];

        if (rootSubject && Array.isArray(rootSubject) && rootSubject.length > 0) {
            return rootSubject.filter((tag) => tag && String(tag).trim());
        }

        if (exif.Keywords) {
            if (Array.isArray(exif.Keywords)) {
                tags.push(...exif.Keywords);
            } else {
                tags.push(exif.Keywords);
            }
        }

        if (exif.Subject && !tags.includes(exif.Subject)) {
            if (Array.isArray(exif.Subject)) {
                tags.push(...exif.Subject);
            } else {
                tags.push(exif.Subject);
            }
        }

        return tags.filter((tag) => tag && String(tag).trim());
    }

    function extractShootingParams(exif) {
        const params = [];

        if (exif.FocalLength) {
            params.push({label: "焦距", value: exif.FocalLength});
        }

        if (exif.FNumber || exif.Aperture) {
            const aperture = exif.FNumber || exif.Aperture;
            params.push({label: "光圈", value: `f/${aperture}`});
        }

        if (exif.ExposureTime || exif.ShutterSpeed) {
            const shutter = exif.ExposureTime || exif.ShutterSpeed;
            params.push({label: "曝光时间", value: shutter});
        }

        if (exif.ISO) {
            params.push({label: "ISO", value: exif.ISO});
        }

        return params;
    }

    function extractDeviceInfo(exif) {
        const info = [];

        if (exif.Make && exif.Model) {
            info.push({label: "相机", value: `${exif.Make} ${exif.Model}`});
        } else if (exif.Model) {
            info.push({label: "相机", value: exif.Model});
        }

        if (exif.LensModel || exif.Lens) {
            info.push({label: "镜头", value: exif.LensModel || exif.Lens});
        }

        if (exif.FocalLengthIn35mmFormat) {
            info.push({label: "35mm等效", value: `${exif.FocalLengthIn35mmFormat} mm`});
        }

        return info;
    }

    function extractShootingMode(exif) {
        const modes = [];

        if (exif.WhiteBalance) {
            modes.push({label: "白平衡", value: exif.WhiteBalance});
        }

        if (exif.ExposureProgram) {
            modes.push({label: "曝光程序", value: exif.ExposureProgram});
        }

        if (exif.ExposureMode) {
            modes.push({label: "曝光模式", value: exif.ExposureMode});
        }

        if (exif.MeteringMode) {
            modes.push({label: "测光模式", value: exif.MeteringMode});
        }

        if (exif.Flash) {
            modes.push({label: "闪光灯", value: exif.Flash});
        }

        if (exif.SceneCaptureType) {
            modes.push({label: "场景模式", value: exif.SceneCaptureType});
        }

        return modes;
    }

    function extractGPSLocation(exif) {
        const location = [];

        if (exif.GPSLatitude && exif.GPSLongitude) {
            const latRef = exif.GPSLatitudeRef || "N";
            const lonRef = exif.GPSLongitudeRef || "E";
            const lat = formatGPSCoordinate(exif.GPSLatitude, latRef);
            const lon = formatGPSCoordinate(exif.GPSLongitude, lonRef);

            location.push({label: "经纬度", value: `${lat}, ${lon}`});
        }

        if (exif.GPSAltitude) {
            let altitude = exif.GPSAltitude;
            if (typeof altitude === "string") {
                const match = altitude.match(/([\d.]+)/);
                if (match) {
                    altitude = parseFloat(match[1]);
                }
            }

            location.push({label: "海拔", value: `${altitude} m`});
        }

        return location;
    }

    function formatGPSCoordinate(coord, ref) {
        if (typeof coord === "number") {
            return `${coord.toFixed(6)}° ${ref}`;
        }

        const dmsPattern = /([\d.]+)\s*deg\s*([\d.]+)'\s*([\d.]+)"/;
        const match = String(coord).match(dmsPattern);

        if (match) {
            const degrees = parseFloat(match[1]);
            const minutes = parseFloat(match[2]);
            const seconds = parseFloat(match[3]);
            const decimal = degrees + minutes / 60 + seconds / 3600;
            return `${decimal.toFixed(6)}° ${ref}`;
        }

        return `${coord} ${ref}`;
    }

    return {
        createMetadataPanel,
        updateMetadataPanel,
        renderStarRating,
        extractTags,
        extractShootingParams,
        extractDeviceInfo,
        extractShootingMode,
        extractGPSLocation,
        formatGPSCoordinate,
    };
})();
