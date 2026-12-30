import { ShoppingListItem, GROCERY_CATEGORY_LABELS } from '../types/newFeatures';
import { Language } from '../i18n/translations';
import { formatMAD, formatToDateStr } from './budgetUtils';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function renderShoppingListToPng(
  items: ShoppingListItem[],
  lang: Language,
  bannerImageUrl?: string
): Promise<{ dataUrl: string; blob: Blob | null }> {
  // Ensure web fonts (Arabic/Latin) are settled before drawing on canvas
  try {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Fallback cleanly if fonts API unavailable
  }

  const isRtl = lang === 'ar';
  const width = 940;
  const spiralH = 26;
  const headerH = 200;
  const rowH = 72;
  const paddingX = 40;
  const bodyPadY = 24;
  const footerH = 104;
  const rowsCount = Math.max(1, items.length);
  const height = 24 + spiralH + headerH + bodyPadY * 2 + rowsCount * rowH + footerH + 24;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  ctx.scale(scale, scale);
  ctx.direction = isRtl ? 'rtl' : 'ltr';

  // Soft outer backdrop
  ctx.fillStyle = '#E2ECEA';
  ctx.fillRect(0, 0, width, height);

  const cardX = 20;
  const cardY = 20 + spiralH / 2;
  const cardW = width - 40;
  const cardH = height - 40 - spiralH / 2;

  // Outer Memo Paper Card Frame (warm ruled notebook paper)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E6D6B8';
  ctx.stroke();
  ctx.restore();

  // Spiral Notebook Metal Rings along the top edge
  const ringCount = 10;
  const ringSpacing = (cardW - 120) / (ringCount - 1);
  for (let i = 0; i < ringCount; i++) {
    const rx = cardX + 60 + i * ringSpacing;
    // Punch hole
    ctx.beginPath();
    ctx.arc(rx, cardY + 14, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#0B2B29';
    ctx.fill();
    // Metal ring loop
    ctx.save();
    drawRoundedRect(ctx, rx - 5, cardY - 12, 10, 28, 5);
    const ringGrad = ctx.createLinearGradient(rx - 5, cardY - 12, rx + 5, cardY + 16);
    ringGrad.addColorStop(0, '#CBD5E1');
    ringGrad.addColorStop(0.5, '#64748B');
    ringGrad.addColorStop(1, '#334155');
    ctx.fillStyle = ringGrad;
    ctx.fill();
    ctx.restore();
  }

  // Header Banner area (clipped rounded top below rings)
  const bannerY = cardY + 26;
  ctx.save();
  drawRoundedRect(ctx, cardX + 14, bannerY, cardW - 28, headerH, 22);
  ctx.clip();

  const headerGrad = ctx.createLinearGradient(
    cardX + 14,
    bannerY,
    cardX + cardW - 14,
    bannerY + headerH
  );
  headerGrad.addColorStop(0, '#0A2524');
  headerGrad.addColorStop(0.55, '#0F4C4C');
  headerGrad.addColorStop(1, '#065F46');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX + 14, bannerY, cardW - 28, headerH);

  if (bannerImageUrl) {
    const img = await loadImage(bannerImageUrl);
    if (img) {
      const imgAspect = img.width / img.height;
      const boxW = cardW - 28;
      const boxH = headerH;
      const boxAspect = boxW / boxH;
      let drawW = boxW;
      let drawH = boxH;
      let offsetX = cardX + 14;
      let offsetY = bannerY;
      if (imgAspect > boxAspect) {
        drawH = boxH;
        drawW = boxH * imgAspect;
        offsetX = cardX + 14 - (drawW - boxW) / 2;
      } else {
        drawW = boxW;
        drawH = boxW / imgAspect;
        offsetY = bannerY - (drawH - boxH) / 2;
      }
      ctx.globalAlpha = 0.58;
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      ctx.globalAlpha = 1;
    }
  }

  // Scrim for crisp WCAG AAA text contrast
  const scrim = ctx.createLinearGradient(0, bannerY, 0, bannerY + headerH);
  scrim.addColorStop(0, 'rgba(10, 37, 36, 0.42)');
  scrim.addColorStop(1, 'rgba(10, 37, 36, 0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(cardX + 14, bannerY, cardW - 28, headerH);

  const today = formatToDateStr(new Date());
  const checkedCount = items.filter((i) => i.checked).length;
  const pendingCount = items.length - checkedCount;
  const totalEstimated = items.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);
  const inBasketEstimated = items
    .filter((i) => i.checked)
    .reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);

  const primaryX = isRtl ? width - paddingX - 18 : paddingX + 18;
  const oppositeX = isRtl ? paddingX + 18 : width - paddingX - 18;

  ctx.fillStyle = '#6EE7B7';
  ctx.font = 'bold 17px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText(
    isRtl ? `مذكرة التقدية · ${today}` : `Mémo courses · ${today}`,
    primaryX,
    bannerY + 46
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    isRtl ? 'لائحة التقدية اللازمة' : 'Liste de courses',
    primaryX,
    bannerY + 96
  );

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 17px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    isRtl
      ? `${items.length} أصناف · ${checkedCount} في القُفّة · ${pendingCount} متبقية`
      : `${items.length} article(s) · ${checkedCount} pris · ${pendingCount} restants`,
    primaryX,
    bannerY + 136
  );

  // Totals on opposite side
  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 15px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    isRtl ? 'إجمالي المذكرة' : 'Total estimé',
    oppositeX,
    bannerY + 86
  );
  ctx.fillStyle = '#34D399';
  ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatMAD(totalEstimated, lang), oppositeX, bannerY + 124);

  if (checkedCount > 0) {
    ctx.fillStyle = '#FDE68A';
    ctx.font = '700 15px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      isRtl
        ? `في القُفّة: ${formatMAD(inBasketEstimated, lang)}`
        : `Qoffa : ${formatMAD(inBasketEstimated, lang)}`,
      oppositeX,
      bannerY + 156
    );
  }

  ctx.restore();

  // Body Rows (Ruled Notebook Lines)
  const listStartY = bannerY + headerH + bodyPadY;

  if (items.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 20px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isRtl ? 'مذكرة التقدية فارغة حالياً' : 'Mémo de courses vide',
      width / 2,
      listStartY + 38
    );
  } else {
    const maxTextWidth = width - 290;
    items.forEach((item, index) => {
      const y = listStartY + index * rowH;
      const catMeta = GROCERY_CATEGORY_LABELS[item.category || 'groceries'];

      // Soft warm highlight for checked items
      if (item.checked) {
        drawRoundedRect(ctx, 40, y + 4, width - 80, rowH - 8, 12);
        ctx.fillStyle = '#ECFDF5';
        ctx.fill();
      } else if (index % 2 === 0) {
        drawRoundedRect(ctx, 40, y + 4, width - 80, rowH - 8, 12);
        ctx.fillStyle = '#FFFBF0';
        ctx.fill();
      }

      // Notebook blue ruled line
      ctx.beginPath();
      ctx.moveTo(46, y + rowH);
      ctx.lineTo(width - 46, y + rowH);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Checkbox square
      const boxSize = 24;
      const boxX = isRtl ? width - 76 : 52;
      const boxY = y + (rowH - boxSize) / 2;
      drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 7);
      if (item.checked) {
        ctx.fillStyle = '#059669';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(boxX + 6, boxY + 12);
        ctx.lineTo(boxX + 10.5, boxY + 17);
        ctx.lineTo(boxX + 18, boxY + 7);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Category indicator dot
      const dotX = isRtl ? boxX - 18 : boxX + boxSize + 18;
      ctx.beginPath();
      ctx.arc(dotX, y + rowH / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = catMeta.dotColor;
      ctx.fill();

      // Item Name + Quantity + Destination
      const textStartX = isRtl ? dotX - 16 : dotX + 16;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = item.checked ? '#047857' : '#0F172A';
      ctx.font = `${item.checked ? '600' : '700'} 20px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif`;

      const catLabel = isRtl ? catMeta.ar : catMeta.fr;
      const subLabel = item.placeName ? `${catLabel}  ·  ${item.placeName}` : catLabel;
      const mainLabel = `${item.name}  ·  ${item.quantity || '1'}`;
      ctx.fillText(mainLabel, textStartX, y + rowH / 2 - 2, maxTextWidth);

      // Draw subtle strikethrough for items already in basket
      if (item.checked) {
        const measuredW = Math.min(ctx.measureText(mainLabel).width, maxTextWidth);
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(4, 120, 87, 0.55)';
        ctx.lineWidth = 1.6;
        const strikeY = y + rowH / 2 - 8;
        if (isRtl) {
          ctx.moveTo(textStartX, strikeY);
          ctx.lineTo(textStartX - measuredW, strikeY);
        } else {
          ctx.moveTo(textStartX, strikeY);
          ctx.lineTo(textStartX + measuredW, strikeY);
        }
        ctx.stroke();
      }

      ctx.fillStyle = '#64748B';
      ctx.font = '500 13.5px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
      ctx.fillText(subLabel, textStartX, y + rowH / 2 + 20, maxTextWidth);

      // Price on opposite edge
      const priceX = isRtl ? 56 : width - 56;
      ctx.textAlign = isRtl ? 'left' : 'right';
      const safePrice = Number(item.estimatedPrice) || 0;
      ctx.fillStyle = safePrice > 0 ? '#0F766E' : '#94A3B8';
      ctx.font = '700 19px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        safePrice > 0 ? formatMAD(safePrice, lang) : '—',
        priceX,
        y + rowH / 2 + 6,
        150
      );
    });
  }

  // Footer
  const footerY = listStartY + rowsCount * rowH + bodyPadY;
  ctx.beginPath();
  ctx.moveTo(44, footerY);
  ctx.lineTo(width - 44, footerY);
  ctx.strokeStyle = '#E6D6B8';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '600 16px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    isRtl ? 'مذكرة التقدية الذكية — تطبيق ميزانيتي' : 'Mémo courses intelligent — Mizaniyati',
    isRtl ? width - 48 : 48,
    footerY + 46
  );

  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.fillStyle = '#0F766E';
  ctx.font = '800 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `${isRtl ? 'المجموع:' : 'Total :'} ${formatMAD(totalEstimated, lang)}`,
    isRtl ? 48 : width - 48,
    footerY + 46
  );

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  return { dataUrl, blob };
}

export async function downloadShoppingPng(
  items: ShoppingListItem[],
  lang: Language,
  bannerImageUrl?: string
): Promise<boolean> {
  const { dataUrl, blob } = await renderShoppingListToPng(items, lang, bannerImageUrl);
  if (!dataUrl && !blob) return false;

  const filename = `tasawuq_memo_${formatToDateStr(new Date())}.png`;
  const a = document.createElement('a');
  let objectUrl: string | null = null;

  if (blob) {
    objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
  } else {
    a.href = dataUrl;
  }
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  if (objectUrl) {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl!);
      } catch {
        // Ignore cleanup errors
      }
    }, 1500);
  }
  return true;
}
