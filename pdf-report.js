const COLORS = {
  navy: [23, 63, 120],
  navyDark: [18, 49, 92],
  teal: [18, 169, 149],
  text: [35, 54, 74],
  muted: [89, 108, 128],
  border: [220, 229, 237],
  pale: [247, 250, 252],
  paleBlue: [237, 246, 253],
  green: [32, 115, 70],
  paleGreen: [240, 250, 244],
  red: [164, 59, 44],
  paleRed: [255, 244, 243]
};

const MARGIN = 18;
const FOOTER_SPACE = 20;

function loadLogo() {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The Sagility logo could not be loaded for the PDF.'));
    image.src = new URL('./PDM%20Assessment/sagility-logo.png', import.meta.url).href;
  });
}

let logoPromise = typeof Image === 'function' ? loadLogo() : null;
if (logoPromise) logoPromise.catch(() => {});

function formatReportDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : String(value || '-');
}

function cleanFileName(value) {
  return String(value || 'Assessment-Result')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export async function downloadBrandedReport({
  assessmentTitle,
  candidate,
  metrics,
  sections,
  passed,
  fileName
}) {
  const JsPDF = window.jspdf && window.jspdf.jsPDF;
  if (typeof JsPDF !== 'function') throw new Error('The PDF library could not be loaded.');

  const logo = await (logoPromise || loadLogo());
  const pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - MARGIN * 2;
  let cursorY = 54;

  function setTextColor(color) {
    pdf.setTextColor(color[0], color[1], color[2]);
  }

  function setFillColor(color) {
    pdf.setFillColor(color[0], color[1], color[2]);
  }

  function setDrawColor(color) {
    pdf.setDrawColor(color[0], color[1], color[2]);
  }

  function drawHeader(continued = false) {
    if (continued) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      setTextColor(COLORS.navy);
      pdf.text(`${assessmentTitle} - continued`, MARGIN, 17);
      setDrawColor(COLORS.border);
      pdf.setLineWidth(0.35);
      pdf.line(MARGIN, 21, pageWidth - MARGIN, 21);
      cursorY = 28;
      return;
    }

    setFillColor([255, 255, 255]);
    pdf.rect(0, 0, pageWidth, 44, 'F');

    const boxWidth = 48;
    const boxHeight = 17;
    const ratio = logo.naturalWidth / logo.naturalHeight;
    const imageWidth = Math.min(boxWidth, boxHeight * ratio);
    const imageHeight = imageWidth / ratio;
    pdf.addImage(
      logo,
      'PNG',
      MARGIN + (54 - imageWidth) / 2,
      9 + (25 - imageHeight) / 2,
      imageWidth,
      imageHeight
    );

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    setTextColor(COLORS.navy);
    pdf.text(assessmentTitle, MARGIN + 64, 20);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    setTextColor(COLORS.muted);
    pdf.text('CANDIDATE PERFORMANCE REPORT', MARGIN + 64, 29);
    setFillColor(COLORS.teal);
    pdf.rect(0, 44, pageWidth, 2, 'F');
  }

  function drawCandidateCard() {
    const cardX = MARGIN;
    const cardInnerX = MARGIN + 6;
    const cardInnerWidth = contentWidth - 12;
    const nameWidth = cardInnerWidth * 0.36;
    const emailGap = 8;
    const emailX = cardInnerX + nameWidth + emailGap;
    const emailWidth = cardInnerWidth - nameWidth - emailGap;

    setFillColor(COLORS.pale);
    setDrawColor(COLORS.border);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(cardX, cursorY, contentWidth, 52, 2, 2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    setTextColor(COLORS.muted);
    pdf.text('CANDIDATE', cardInnerX, cursorY + 8);
    pdf.text('EMAIL', emailX, cursorY + 8);

    pdf.setFontSize(11);
    setTextColor(COLORS.text);
    pdf.text(pdf.splitTextToSize(String(candidate.name || 'Not recorded'), nameWidth).slice(0, 2), cardInnerX, cursorY + 14);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    setTextColor(COLORS.text);
    pdf.text(pdf.splitTextToSize(String(candidate.email || 'Not recorded'), emailWidth).slice(0, 3), emailX, cursorY + 14);

    setDrawColor(COLORS.border);
    pdf.setLineWidth(0.25);
    pdf.line(emailX - emailGap / 2, cursorY + 7, emailX - emailGap / 2, cursorY + 26);

    const fields = [
      ['LOCATION', candidate.location],
      ['SEAT', candidate.seatNumber],
      ['DATE', formatReportDate(candidate.date)],
      ['DURATION', candidate.duration]
    ];
    const gap = 4;
    const fieldWidth = (contentWidth - 12 - gap * 3) / 4;
    fields.forEach(([label, value], index) => {
      const x = MARGIN + 6 + index * (fieldWidth + gap);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.5);
      setTextColor(COLORS.muted);
      pdf.text(label, x, cursorY + 33);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      setTextColor(COLORS.text);
      const lines = pdf.splitTextToSize(String(value || 'Not recorded'), fieldWidth).slice(0, 2);
      pdf.text(lines, x, cursorY + 39);
    });
    cursorY += 60;
  }

  function drawMetrics() {
    const gap = 4;
    const cardWidth = (contentWidth - gap * (metrics.length - 1)) / metrics.length;
    metrics.forEach((metric, index) => {
      const x = MARGIN + index * (cardWidth + gap);
      const isOutcome = metric.kind === 'outcome';
      const stateColor = metric.status === 'review'
        ? [161, 101, 0]
        : passed ? COLORS.green : COLORS.red;
      const stateFill = metric.status === 'review'
        ? [255, 249, 235]
        : passed ? COLORS.paleGreen : COLORS.paleRed;
      setFillColor(isOutcome ? stateFill : COLORS.paleBlue);
      setDrawColor(isOutcome ? stateColor : COLORS.border);
      pdf.setLineWidth(0.35);
      pdf.roundedRect(x, cursorY, cardWidth, 37, 2, 2, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7);
      setTextColor(COLORS.muted);
      pdf.text(String(metric.label || '').toUpperCase(), x + 4, cursorY + 8);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(String(metric.value || '').length > 12 ? 10 : 15);
      setTextColor(isOutcome ? stateColor : COLORS.navy);
      const valueLines = pdf.splitTextToSize(String(metric.value || '-'), cardWidth - 8).slice(0, 2);
      pdf.text(valueLines, x + 4, cursorY + 18);

      if (metric.note) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        setTextColor(COLORS.muted);
        pdf.text(pdf.splitTextToSize(String(metric.note), cardWidth - 8).slice(0, 1), x + 4, cursorY + 31);
      }
    });
    cursorY += 47;
  }

  function startContinuationPage() {
    pdf.addPage();
    drawHeader(true);
  }

  function drawSectionHeading(title) {
    if (cursorY + 13 > pageHeight - FOOTER_SPACE) startContinuationPage();
    setFillColor(COLORS.paleBlue);
    pdf.roundedRect(MARGIN, cursorY, contentWidth, 9, 1.5, 1.5, 'F');
    setFillColor(COLORS.teal);
    pdf.rect(MARGIN, cursorY, 2, 9, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    setTextColor(COLORS.navy);
    pdf.text(String(title), MARGIN + 5, cursorY + 6);
    cursorY += 13;
  }

  function drawBlock(label, text) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    const lines = pdf.splitTextToSize(String(text || 'Not recorded'), contentWidth - 10);
    let offset = 0;
    let blockLabel = String(label || 'Details');
    while (offset < lines.length) {
      if (cursorY + 17 > pageHeight - FOOTER_SPACE) startContinuationPage();
      const availableHeight = pageHeight - FOOTER_SPACE - cursorY;
      const maxLines = Math.max(1, Math.floor((availableHeight - 14) / 4.5));
      const pageLines = lines.slice(offset, offset + maxLines);
      const blockHeight = 10 + pageLines.length * 4.5;

      setFillColor(COLORS.pale);
      setDrawColor(COLORS.border);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(MARGIN, cursorY, contentWidth, blockHeight, 1.5, 1.5, 'FD');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      setTextColor(COLORS.navy);
      pdf.text(blockLabel, MARGIN + 4, cursorY + 5.5);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      setTextColor(COLORS.text);
      pageLines.forEach((line, index) => {
        pdf.text(line, MARGIN + 4, cursorY + 10 + index * 4.5);
      });

      offset += pageLines.length;
      cursorY += blockHeight + 4;
      blockLabel = `${label || 'Details'} (continued)`;
      if (offset < lines.length) startContinuationPage();
    }
  }

  function addFooters() {
    const pages = pdf.internal.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) {
      pdf.setPage(page);
      setDrawColor(COLORS.border);
      pdf.setLineWidth(0.3);
      pdf.line(MARGIN, pageHeight - 13, pageWidth - MARGIN, pageHeight - 13);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      setTextColor(COLORS.muted);
      pdf.text('SAGILITY ASSESSMENT CENTER | CONFIDENTIAL', MARGIN, pageHeight - 7);
      pdf.text(`Page ${page} of ${pages}`, pageWidth - MARGIN, pageHeight - 7, { align: 'right' });
    }
  }

  drawHeader();
  drawCandidateCard();
  drawMetrics();
  sections.forEach(section => {
    drawSectionHeading(section.title);
    section.blocks.forEach(block => drawBlock(block.label, block.text));
    cursorY += 3;
  });
  addFooters();

  pdf.setProperties({
    title: `${assessmentTitle} - Candidate Result`,
    subject: 'Candidate assessment result report',
    author: 'Sagility Assessment Center'
  });
  pdf.save(`${cleanFileName(fileName)}.pdf`);
}
