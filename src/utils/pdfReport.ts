import { jsPDF } from 'jspdf';
import type { EnrichedNarrativeReport } from './narrativeReportBuilder';

export function downloadNarrativeReportPdf(report: EnrichedNarrativeReport): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 46;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      doc.setFillColor(27, 67, 44);
      doc.rect(0, 0, pageWidth, 6, 'F');
      y = 48;
    }
  };

  const drawSectionHeading = (label: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(27, 67, 44);
    doc.text(label.toUpperCase(), margin, y);
    y += 6;
    doc.setDrawColor(212, 223, 205);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  // Top forest green band
  doc.setFillColor(27, 67, 44);
  doc.rect(0, 0, pageWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 107, 94);
  doc.text(`AGAPNET NCR ISP & SERVICE PROBLEM NARRATIVE REPORT   |   ${report.cityScope.toUpperCase()}`, margin, y);
  y += 20;

  // Primary PDF Title formatted strictly as City_Month_Date_Year
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(22, 48, 34);
  doc.text(report.pdfTitle, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(63, 87, 71);
  const subtitleLines = doc.splitTextToSize(report.title, maxWidth) as string[];
  doc.text(subtitleLines, margin, y);
  y += subtitleLines.length * 14 + 6;

  doc.setFontSize(9.5);
  doc.setTextColor(90, 107, 94);
  doc.text(
    `Scope: ${report.scopeWindow}   •   Date: ${report.monthName} ${report.dayLabel}, ${report.yearLabel}   •   ${report.authorLead}`,
    margin,
    y,
  );
  y += 18;

  // 1. Executive Summary
  drawSectionHeading('1. Executive Summary — ISP & Service Problem Overview');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(22, 48, 34);
  const summaryLines = doc.splitTextToSize(report.summary, maxWidth) as string[];
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 14 + 16;

  // 2. Service KPI Review Snapshot & Visual Figures
  drawSectionHeading('2. Visuals & Service Problem KPI Snapshot');
  ensureSpace(160);

  const cardGap = 10;
  const cardWidth = (maxWidth - cardGap * 3) / 4;
  const cards = [
    { label: 'SERVICE PROBLEMS', value: String(report.kpiMetrics.totalRecords) },
    { label: 'RECURRING CLUSTERS', value: String(report.kpiMetrics.clusterCandidates) },
    { label: 'SEVERE OUTAGES', value: String(report.kpiMetrics.criticalOrMajorCount) },
    { label: 'CORROBORATED', value: `${report.kpiMetrics.avgCompletenessPct}%` },
  ];

  cards.forEach((card, idx) => {
    const cx = margin + idx * (cardWidth + cardGap);
    doc.setFillColor(245, 248, 243);
    doc.setDrawColor(216, 224, 211);
    doc.roundedRect(cx, y, cardWidth, 46, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(90, 107, 94);
    doc.text(card.label, cx + 8, y + 15);

    doc.setFontSize(14);
    doc.setTextColor(27, 67, 44);
    doc.text(card.value, cx + 8, y + 36);
  });
  y += 60;

  // Embedded Vector Chart: Figure 1 - ISP Distribution
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 227, 215);
  const chartBoxH = 92;
  doc.roundedRect(margin, y, maxWidth, chartBoxH, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(22, 48, 34);
  doc.text(`Figure 1: Service Problem Reports by ISP (${report.cityScope})`, margin + 12, y + 16);

  const maxIspCount = Math.max(1, ...report.ispCounts.map((i) => i.count));
  const barAreaX = margin + 74;
  const barMaxW = maxWidth - 150;

  report.ispCounts.forEach((row, idx) => {
    const rowY = y + 32 + idx * 19;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(22, 48, 34);
    doc.text(row.isp, margin + 12, rowY + 8);

    // Track
    doc.setFillColor(239, 243, 236);
    doc.roundedRect(barAreaX, rowY, barMaxW, 10, 3, 3, 'F');

    // Fill bar
    const barW = row.count === 0 ? 0 : Math.max(10, Math.round((row.count / maxIspCount) * barMaxW));
    if (barW > 0) {
      if (idx === 0) doc.setFillColor(27, 67, 44);
      else doc.setFillColor(124, 149, 134);
      doc.roundedRect(barAreaX, rowY, barW, 10, 3, 3, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(63, 87, 71);
    doc.text(`${row.count} (${row.sharePct}%)`, barAreaX + barMaxW + 8, rowY + 8);
  });
  y += chartBoxH + 14;

  // Embedded Vector Chart: Figure 2 - Service Problem Types & Severity Breakdown
  if (report.symptomCounts.length > 0) {
    const symBoxH = 34 + Math.min(4, report.symptomCounts.length) * 18 + 14;
    ensureSpace(symBoxH + 14);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(220, 227, 215);
    doc.roundedRect(margin, y, maxWidth, symBoxH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 48, 34);
    doc.text(`Figure 2: Reported Service Problem Categories (${report.cityScope})`, margin + 12, y + 16);

    const maxSym = Math.max(1, ...report.symptomCounts.map((s) => s.count));
    const symBarX = margin + 128;
    const symBarMaxW = maxWidth - 204;

    report.symptomCounts.slice(0, 4).forEach((row, idx) => {
      const rowY = y + 28 + idx * 18;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(22, 48, 34);
      doc.text(row.symptom.slice(0, 22), margin + 12, rowY + 8);

      doc.setFillColor(239, 243, 236);
      doc.roundedRect(symBarX, rowY, symBarMaxW, 9, 3, 3, 'F');

      const barW = Math.max(10, Math.round((row.count / maxSym) * symBarMaxW));
      doc.setFillColor(idx === 0 ? 27 : 124, idx === 0 ? 67 : 149, idx === 0 ? 44 : 134);
      doc.roundedRect(symBarX, rowY, barW, 9, 3, 3, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(63, 87, 71);
      doc.text(`${row.count} (${row.sharePct}%)`, symBarX + symBarMaxW + 8, rowY + 8);
    });
    y += symBoxH + 18;
  }

  // 3. Key Observations on ISP Performance & NCR Service Problems
  drawSectionHeading('3. Key Observations on ISP Performance & Service Problems');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  for (const obs of report.observations) {
    const lines = doc.splitTextToSize(`• ${obs}`, maxWidth) as string[];
    ensureSpace(lines.length * 13 + 8);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 6;
  }
  y += 8;

  // 4. Impact Assessment on NCR Subscribers & Communities
  drawSectionHeading('4. Impact Assessment on Subscribers & Local Communities');
  for (const imp of report.impactAssessment) {
    const bodyLines = doc.splitTextToSize(imp.statement, maxWidth - 16) as string[];
    const boxH = bodyLines.length * 13 + 24;
    ensureSpace(boxH + 8);

    doc.setFillColor(239, 230, 200);
    doc.setDrawColor(226, 214, 178);
    doc.roundedRect(margin, y, maxWidth, boxH, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(27, 67, 44);
    doc.text(imp.dimension, margin + 10, y + 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(46, 52, 42);
    doc.text(bodyLines, margin + 10, y + 29);
    y += boxH + 8;
  }
  y += 6;

  // 5. Actionable Recommendations for ISPs
  drawSectionHeading('5. Targeted Recommendations for ISPs');
  for (const rec of report.ispRecommendations) {
    const actionLines = doc.splitTextToSize(`${rec.isp} [${rec.priority} Priority]: ${rec.action}`, maxWidth - 14) as string[];
    const metaLines = doc.splitTextToSize(`${rec.rationale}  |  Target: ${rec.targetWindow}`, maxWidth - 14) as string[];
    const blockH = actionLines.length * 13 + metaLines.length * 12 + 16;
    ensureSpace(blockH + 8);

    doc.setFillColor(248, 250, 246);
    doc.setDrawColor(216, 224, 211);
    doc.roundedRect(margin, y, maxWidth, blockH, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 48, 34);
    doc.text(actionLines, margin + 10, y + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 107, 94);
    doc.text(metaLines, margin + 10, y + 16 + actionLines.length * 13);

    y += blockH + 8;
  }
  y += 6;

  // 6. Scope & Data Context
  drawSectionHeading('6. Scope & Data Context');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  for (const lim of report.limitations) {
    const lines = doc.splitTextToSize(`• ${lim}`, maxWidth) as string[];
    ensureSpace(lines.length * 12 + 6);
    doc.text(lines, margin, y);
    y += lines.length * 12 + 5;
  }

  doc.save(`${report.pdfTitle}.pdf`);
}
