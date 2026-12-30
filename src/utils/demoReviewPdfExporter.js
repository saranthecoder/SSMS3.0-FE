const buildDist = (reviews = [], field = 'rating') => {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of reviews) {
    const v = Math.round(Number(r?.[field]) || 0);
    if (v >= 1 && v <= 5) dist[v] += 1;
  }
  return dist;
};

const avgOf = (arr = []) =>
  arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

const sanitizePdfText = (val = '') =>
  String(val || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '') // strip emojis that jsPDF Helvetica can't render
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Generates and downloads a strictly anonymous Daily Demo Peer Reviews PDF report.
 * Zero reviewer identity is included anywhere in the generated PDF.
 */
export const exportDailyDemoReviewsPdf = async ({
  sessions = [],
  dateStr = '',
  batchLabel = 'All Batches'
}) => {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;

  const displayDate = dateStr
    ? new Date(`${dateStr}T00:00:00+05:30`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

  const sortedSessions = sessions
    .slice()
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  // Aggregate daily KPIs
  const allOverall = [];
  const allComm = [];
  const allUnd = [];
  let totalLiked = 0;
  for (const s of sortedSessions) {
    for (const r of s.reviews || []) {
      if (Number(r.rating) >= 1) allOverall.push(Number(r.rating));
      if (Number(r.communication) >= 1) allComm.push(Number(r.communication));
      if (Number(r.understanding) >= 1) allUnd.push(Number(r.understanding));
      if (r.likedByPresenter) totalLiked += 1;
    }
  }

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(245, 158, 11); // amber-500 accent line
  doc.rect(0, 30, pageWidth, 1.4, 'F');

  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text("SRMS27  •  SARU'S MANAGEMENT SYSTEM", margin, 10);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('Daily Anonymous Demo Peer Reviews Report', margin, 18.5);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Date: ${displayDate}   |   Batch: ${sanitizePdfText(batchLabel)}   |   Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
    margin,
    25.5
  );

  let cursorY = 37;

  // Daily KPI Strip (6 cards)
  const kpis = [
    { label: 'TOTAL DEMOS', value: String(sortedSessions.length), color: [248, 250, 252], text: [15, 23, 42] },
    { label: 'TOTAL REVIEWS', value: String(allOverall.length), color: [236, 253, 245], text: [4, 120, 87] },
    { label: 'LIKED REVIEWS', value: String(totalLiked), color: [255, 241, 242], text: [190, 18, 60] },
    { label: 'AVG COMM.', value: allComm.length ? `${avgOf(allComm).toFixed(2)}/5` : '—', color: [240, 249, 255], text: [3, 105, 161] },
    { label: 'AVG UNDERST.', value: allUnd.length ? `${avgOf(allUnd).toFixed(2)}/5` : '—', color: [245, 243, 255], text: [109, 40, 217] },
    { label: 'AVG OVERALL', value: allOverall.length ? `${avgOf(allOverall).toFixed(2)}/5` : '—', color: [255, 251, 235], text: [180, 83, 9] }
  ];
  const gap = 2.5;
  const cardW = (contentWidth - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, i) => {
    const x = margin + i * (cardW + gap);
    doc.setFillColor(...k.color);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, cursorY, cardW, 16, 2, 2, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(k.label, x + cardW / 2, cursorY + 5.5, { align: 'center' });
    doc.setTextColor(...k.text);
    doc.setFontSize(12);
    doc.text(k.value, x + cardW / 2, cursorY + 12.2, { align: 'center' });
  });
  cursorY += 22;

  // Section 1: Summary Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Daily Demo Summary', margin, cursorY);
  cursorY += 3;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [['#', 'Student Name', 'Roll No', 'Topic', 'Time', 'Status', 'Reviews', 'Liked', 'Comm /5', 'Underst. /5', 'Overall /5']],
    body: sortedSessions.map((s, idx) => {
      const likedCount = (Array.isArray(s.reviews) ? s.reviews : []).filter((r) => r.likedByPresenter).length;
      return [
        idx + 1,
        sanitizePdfText(s.presenterName || 'Student'),
        sanitizePdfText(s.presenterRollNumber || '—'),
        sanitizePdfText(s.topic || 'Demo'),
        s.createdAt
          ? new Date(s.createdAt).toLocaleTimeString('en-IN', {
              timeZone: 'Asia/Kolkata',
              hour: '2-digit',
              minute: '2-digit'
            })
          : '—',
        s.status === 'open' ? 'LIVE' : 'CLOSED',
        s.totalReviews || 0,
        likedCount,
        Number(s.avgCommunication) > 0 ? Number(s.avgCommunication).toFixed(2) : '—',
        Number(s.avgUnderstanding) > 0 ? Number(s.avgUnderstanding).toFixed(2) : '—',
        Number(s.totalReviews) > 0 ? Number(s.avgRating).toFixed(2) : '—'
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 2.1, valign: 'middle' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.0 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 6.5 },
      6: { halign: 'center', cellWidth: 12 },
      7: { halign: 'center', cellWidth: 11, textColor: [190, 18, 60], fontStyle: 'bold' },
      8: { halign: 'center', cellWidth: 13 },
      9: { halign: 'center', cellWidth: 15 },
      10: { halign: 'center', cellWidth: 14, fontStyle: 'bold' }
    }
  });

  cursorY = doc.lastAutoTable.finalY + 8;

  // Section 2: Detailed Anonymous Breakdown per Demo
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  if (cursorY > pageHeight - 40) {
    doc.addPage();
    cursorY = 16;
  }
  doc.text('Detailed Anonymous Breakdown by Student', margin, cursorY);
  cursorY += 5;

  sortedSessions.forEach((s, idx) => {
    const reviews = Array.isArray(s.reviews) ? s.reviews : [];
    const sessionLikedCount = reviews.filter((r) => r.likedByPresenter).length;
    const commDist = s.communicationDistribution || buildDist(reviews, 'communication');
    const undDist = s.understandingDistribution || buildDist(reviews, 'understanding');
    const overallDist = s.distribution || buildDist(reviews, 'rating');

    if (cursorY > pageHeight - 55) {
      doc.addPage();
      cursorY = 16;
    }

    // Student Demo Header Bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, cursorY, contentWidth, 12.5, 1.5, 1.5, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `${idx + 1}. ${sanitizePdfText(s.presenterName)} (${sanitizePdfText(s.presenterRollNumber || '—')})`,
      margin + 3,
      cursorY + 5
    );

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `Topic: ${sanitizePdfText(s.topic)}  •  ${sanitizePdfText(s.batchName || '')}  •  ${s.totalReviews || 0} anonymous review${s.totalReviews === 1 ? '' : 's'}  •  ${sessionLikedCount} liked`,
      margin + 3,
      cursorY + 9.8
    );

    doc.setTextColor(180, 83, 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      `Overall: ${s.totalReviews > 0 ? Number(s.avgRating).toFixed(2) : '—'}/5`,
      pageWidth - margin - 3,
      cursorY + 7.5,
      { align: 'right' }
    );
    cursorY += 14.5;

    // 3-Category Distribution Table
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Category', 'Avg /5', '5 Star', '4 Star', '3 Star', '2 Star', '1 Star']],
      body: [
        ['Communication', Number(s.avgCommunication) > 0 ? Number(s.avgCommunication).toFixed(2) : '—', commDist[5] || 0, commDist[4] || 0, commDist[3] || 0, commDist[2] || 0, commDist[1] || 0],
        ['Understanding', Number(s.avgUnderstanding) > 0 ? Number(s.avgUnderstanding).toFixed(2) : '—', undDist[5] || 0, undDist[4] || 0, undDist[3] || 0, undDist[2] || 0, undDist[1] || 0],
        ['Overall Rating', Number(s.totalReviews) > 0 ? Number(s.avgRating).toFixed(2) : '—', overallDist[5] || 0, overallDist[4] || 0, overallDist[3] || 0, overallDist[2] || 0, overallDist[1] || 0]
      ],
      styles: { fontSize: 7.4, cellPadding: 1.8, halign: 'center' },
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 7.1 },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold', cellWidth: 34 },
        1: { fontStyle: 'bold' }
      }
    });

    cursorY = doc.lastAutoTable.finalY + 2.5;

    // Anonymous Reviews Table
    if (reviews.length > 0) {
      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [['#', 'Comm.', 'Underst.', 'Overall', 'Liked', 'Anonymous Suggestion / Feedback']],
        body: reviews.map((r, rIdx) => [
          rIdx + 1,
          Number(r.communication) >= 1 ? `${r.communication}/5` : '—',
          Number(r.understanding) >= 1 ? `${r.understanding}/5` : '—',
          Number(r.rating) >= 1 ? `${r.rating}/5` : '—',
          r.likedByPresenter ? 'Liked' : '—',
          sanitizePdfText(r.suggestion) || 'Ratings only (no suggestion written).'
        ]),
        styles: { fontSize: 7.4, cellPadding: 2, overflow: 'linebreak' },
        headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontSize: 7.1 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          1: { halign: 'center', cellWidth: 14 },
          2: { halign: 'center', cellWidth: 15 },
          3: { halign: 'center', cellWidth: 14, fontStyle: 'bold' },
          4: { halign: 'center', cellWidth: 14 },
          5: { cellWidth: 'auto' }
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 4 && data.cell.raw === 'Liked') {
            data.cell.styles.textColor = [190, 18, 60];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      });
      cursorY = doc.lastAutoTable.finalY + 7;
    } else {
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.text('No anonymous reviews submitted for this demo.', margin + 3, cursorY + 3.5);
      cursorY += 8;
    }
  });

  // Page footers (strict anonymity note + page numbers)
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(
      'Strictly Anonymous Report — Reviewer identities are never stored or included.',
      margin,
      pageHeight - 5.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 5.5, { align: 'right' });
  }

  const safeBatch = String(batchLabel || 'All-Batches')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `SRMS27-Demo-Reviews-${dateStr || 'daily'}-${safeBatch || 'batch'}.pdf`;
  doc.save(filename);
  return { filename, demoCount: sortedSessions.length, reviewCount: allOverall.length };
};
