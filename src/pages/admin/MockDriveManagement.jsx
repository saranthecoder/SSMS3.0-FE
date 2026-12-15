import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { Plus, Trash2, Award, Upload, Download, Loader2, Search, Check, AlertCircle, RefreshCw, Eye, EyeOff, X, Save, Edit3, FileSpreadsheet } from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';

const formatScore = (val) => {
  if (val === undefined || val === null) return 'N/A';
  if (isNaN(val)) return '0';
  return String(Math.round((Number(val) + Number.EPSILON) * 100) / 100);
};

const TEST_HEADING_PRESETS = {
  'Mock Drive': [
    { name: 'Aptitude', maxMarks: 25 },
    { name: 'MCQ', maxMarks: 25 },
    { name: 'Coding', maxMarks: 50 },
    { name: 'Tech HR', maxMarks: 25 },
    { name: 'HR', maxMarks: 25 }
  ],
  'Coding Contest': [
    { name: 'Problem 1', maxMarks: 50 },
    { name: 'Problem 2', maxMarks: 50 },
    { name: 'Problem 3', maxMarks: 100 }
  ],
  'Technical Assessment': [
    { name: 'Objective MCQ', maxMarks: 40 },
    { name: 'Practical Coding', maxMarks: 60 }
  ],
  'Viva / Lab Test': [
    { name: 'Theory Test', maxMarks: 50 },
    { name: 'Lab Execution', maxMarks: 30 },
    { name: 'Viva', maxMarks: 20 }
  ],
  'Weekly / Single Test': [
    { name: 'Score', maxMarks: 100 }
  ],
  'Custom': [
    { name: 'Section 1', maxMarks: 50 },
    { name: 'Section 2', maxMarks: 50 }
  ]
};

const MockDriveManagement = () => {
  const { user } = useAuth();
  const { selectedBatchId, selectedBatchName, batchesList } = useGlobalBatch();
  const [batches, setBatches] = useState([]);
  const [mockDrives, setMockDrives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  
  // Upload & Matching State
  const [importMethod, setImportMethod] = useState('googleSheet'); // 'googleSheet' or 'excel'
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadTestType, setUploadTestType] = useState('Mock Drive');
  const [customHeadings, setCustomHeadings] = useState(TEST_HEADING_PRESETS['Mock Drive']);
  const [selectedUploadBatch, setSelectedUploadBatch] = useState('');
  const [batchRoster, setBatchRoster] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [parsedRows, setParsedRows] = useState([]);
  const [parsedRoundHeaders, setParsedRoundHeaders] = useState([]);
  const [unmatchedStudents, setUnmatchedStudents] = useState([]);
  const [parsedMaxMarks, setParsedMaxMarks] = useState(749);
  const [uploadHideFromLeaderboard, setUploadHideFromLeaderboard] = useState(false);
  const [togglingHideId, setTogglingHideId] = useState(null);

  // Details Modal State
  const [activeMockDrive, setActiveMockDrive] = useState(null);
  const [scoresList, setScoresList] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Score Editing State
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [editRoundScores, setEditRoundScores] = useState([]);
  const [editAptitude, setEditAptitude] = useState(0);
  const [editMcq, setEditMcq] = useState(0);
  const [editCoding, setEditCoding] = useState(0);
  const [editTechHr, setEditTechHr] = useState(0);
  const [editHr, setEditHr] = useState(0);
  const [editGrade, setEditGrade] = useState('Fail');
  const [editAttended, setEditAttended] = useState(false);

  const fetchBatches = async () => {
    try {
      const { data: batchRes } = await axios.get('/batches');
      setBatches(batchRes || []);
      if (batchRes && batchRes.length > 0) {
        const defaultBatch = (selectedBatchId && selectedBatchId !== 'all')
          ? selectedBatchId
          : batchRes[0]._id;
        setSelectedUploadBatch(defaultBatch);
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [selectedBatchId]);

  const fetchMockDrives = async () => {
    try {
      setLoading(true);
      const queryBatch = selectedBatchId || 'all';
      const { data } = await axios.get(`/mock-drives/batch/${queryBatch}`);
      setMockDrives(data);
    } catch (error) {
      console.error('Error fetching mock drives:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMockDrives();
  }, [selectedBatchId]);

  const fetchBatchRosterForTemplate = async (targetBatchId) => {
    if (!targetBatchId) {
      setBatchRoster([]);
      return [];
    }
    setLoadingRoster(true);
    try {
      const { data } = await axios.get(`/auth/students?batchId=${targetBatchId}`);
      const list = Array.isArray(data) ? data : (data?.students || []);
      const sorted = [...list].sort((a, b) =>
        (a.rollNumber || a.name || '').localeCompare(b.rollNumber || b.name || '', undefined, { numeric: true })
      );
      setBatchRoster(sorted);
      return sorted;
    } catch {
      setBatchRoster([]);
      return [];
    } finally {
      setLoadingRoster(false);
    }
  };

  useEffect(() => {
    if (showUploadModal && selectedUploadBatch) {
      fetchBatchRosterForTemplate(selectedUploadBatch);
    }
  }, [showUploadModal, selectedUploadBatch]);

  const handleTestTypeChange = (nextType) => {
    setUploadTestType(nextType);
    if (TEST_HEADING_PRESETS[nextType]) {
      setCustomHeadings(TEST_HEADING_PRESETS[nextType].map(h => ({ ...h })));
    }
  };

  const handleAddDynamicHeading = () => {
    setCustomHeadings(prev => [
      ...prev,
      { name: `Round ${prev.length + 1}`, maxMarks: 25 }
    ]);
  };

  const handleUpdateDynamicHeading = (idx, field, val) => {
    setCustomHeadings(prev => prev.map((h, i) => {
      if (i !== idx) return h;
      return field === 'maxMarks'
        ? { ...h, maxMarks: val === '' ? '' : Number(val) }
        : { ...h, name: val };
    }));
  };

  const handleRemoveDynamicHeading = (idx) => {
    setCustomHeadings(prev => prev.filter((_, i) => i !== idx));
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: 'Delete Mock Drive?',
      text: 'All student marks for this mock drive will be permanently deleted!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(`/mock-drives/${id}`);
        Swal.fire('Deleted!', 'Mock drive has been removed.', 'success');
        fetchMockDrives();
      } catch (error) {
        Swal.fire('Error', 'Could not delete mock drive.', 'error');
      }
    }
  };

  const handleDownloadExcelFormat = async () => {
    const activeHeadings = customHeadings
      .map(h => ({
        name: String(h.name || '').trim(),
        maxMarks: Number(h.maxMarks) > 0 ? Number(h.maxMarks) : 0
      }))
      .filter(h => h.name);

    if (activeHeadings.length === 0) {
      return Swal.fire('Add Headings', 'Please add at least one test/round heading before downloading the template.', 'warning');
    }

    setDownloadingTemplate(true);
    try {
      const batchObj = batches.find(b => b._id === selectedUploadBatch);
      const batchLabel = (batchObj?.batchName || 'Batch').replace(/[^a-z0-9]+/gi, '_');
      const testLabel = (uploadTestType || 'Test').replace(/[^a-z0-9]+/gi, '_');

      // Always sync latest approved students currently in the selected batch
      const latestStudents = selectedUploadBatch
        ? await fetchBatchRosterForTemplate(selectedUploadBatch)
        : [];

      const totalHeaderMax = activeHeadings.reduce((sum, h) => sum + (h.maxMarks || 0), 0);
      const totalColKey = totalHeaderMax > 0 ? `Total (${totalHeaderMax})` : 'Total';
      const headingColKeys = activeHeadings.map(h =>
        h.maxMarks > 0 ? `${h.name} (${h.maxMarks})` : h.name
      );

      const buildRowObject = (s, idx, sampleMode = false) => {
        const rowObj = {
          'S.No.': idx + 1,
          'Roll Number': s.rollNumber || '',
          'Student Name': s.name || '',
          'Email': s.email || ''
        };
        activeHeadings.forEach((h, hIdx) => {
          const colKey = headingColKeys[hIdx];
          rowObj[colKey] = sampleMode ? (h.maxMarks > 0 ? Math.round(h.maxMarks * 0.8) : 40) : '';
        });
        rowObj[totalColKey] = '';
        rowObj['Percentage'] = '';
        rowObj['Grade'] = '';
        return rowObj;
      };

      const studentRows = latestStudents.length > 0
        ? latestStudents.map((s, idx) => buildRowObject(s, idx, false))
        : [
            buildRowObject({ rollNumber: '24HR1A0501', name: 'Sample Student 1', email: 'student1@example.com' }, 0, true),
            buildRowObject({ rollNumber: '24HR1A0502', name: 'Sample Student 2', email: 'student2@example.com' }, 1, true)
          ];

      const ws = XLSX.utils.json_to_sheet(studentRows);
      ws['!cols'] = [
        { wch: 7 },
        { wch: 16 },
        { wch: 24 },
        { wch: 28 },
        ...headingColKeys.map(k => ({ wch: Math.max(14, k.length + 4) })),
        { wch: 13 },
        { wch: 13 },
        { wch: 10 }
      ];

      const guideRows = [
        { Column: 'Roll Number', Requirement: 'Pre-filled from batch students (or USN / Reg No) — used for exact student matching' },
        { Column: 'Student Name', Requirement: 'Pre-filled from batch students (fallback match if Roll No / Email missing)' },
        { Column: 'Email', Requirement: 'Pre-filled from batch students (used for matching)' },
        { Column: headingColKeys.join(', '), Requirement: 'Dynamic score headings! Any heading with numeric values is parsed automatically. Include (Max) in parentheses to set max marks.' },
        { Column: totalColKey, Requirement: 'Optional. If left blank, Total is automatically summed from all score headings.' },
        { Column: 'Percentage', Requirement: 'Optional. If left blank, automatically calculated from Total / Max Marks.' },
        { Column: 'Grade', Requirement: 'Optional (Pass / Fail / Absent). Leave blank to auto-calculate.' }
      ];
      const guideWs = XLSX.utils.json_to_sheet(guideRows);
      guideWs['!cols'] = [{ wch: 48 }, { wch: 78 }];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Test_Scores');
      XLSX.utils.book_append_sheet(wb, guideWs, 'Format_Guide');
      XLSX.writeFile(wb, `SRSMS_${testLabel}_Format_${batchLabel}.xlsx`);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleExcelParse = async (e) => {
    e.preventDefault();
    if (!uploadFile) return Swal.fire('Error', 'Please select an Excel file', 'error');
    if (!selectedUploadBatch) return Swal.fire('Error', 'Please select a batch', 'error');

    setParsing(true);
    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('batchId', selectedUploadBatch);

    try {
      const { data } = await axios.post('/mock-drives/parse-excel', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setParsedRows(data.rows);
      setUnmatchedStudents(data.unmatchedStudents);
      setParsedMaxMarks(data.maxMarks || 749);
      setParsedRoundHeaders(Array.isArray(data.roundHeaders) ? data.roundHeaders : []);
      Swal.fire('Excel Parsed', 'Verify student mappings and dynamic headings before saving.', 'success');
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Failed to parse Excel file', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleGoogleSheetParse = async (e) => {
    e.preventDefault();
    if (!googleSheetUrl.trim()) return Swal.fire('Error', 'Please enter a Google Sheet link', 'error');
    if (!selectedUploadBatch) return Swal.fire('Error', 'Please select a batch', 'error');

    setParsing(true);
    try {
      const { data } = await axios.post('/mock-drives/parse-google-sheet', {
        googleSheetUrl: googleSheetUrl.trim(),
        batchId: selectedUploadBatch
      });
      setParsedRows(data.rows);
      setUnmatchedStudents(data.unmatchedStudents);
      setParsedMaxMarks(data.maxMarks || 749);
      setParsedRoundHeaders(Array.isArray(data.roundHeaders) ? data.roundHeaders : []);
      Swal.fire('Google Sheet Parsed', 'Verify student mappings and dynamic headings before saving.', 'success');
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Failed to parse Google Sheet link', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleManualStudentLink = (rowIndex, studentId) => {
    const student = unmatchedStudents.find(s => s._id === studentId);
    if (!student) return;

    // Link student to the row
    setParsedRows(prev => prev.map(row => {
      if (row.id === rowIndex) {
        return { ...row, matchedStudent: student };
      }
      return row;
    }));

    // Remove student from unmatched list
    setUnmatchedStudents(prev => prev.filter(s => s._id !== studentId));
  };

  const handleSaveMockDrive = async () => {
    if (!uploadTitle.trim()) return Swal.fire('Error', 'Mock drive title is required', 'error');
    if (parsedRows.length === 0) return Swal.fire('Error', 'No parsed data to save', 'error');

    setSaving(true);
    // Prepare scores array
    const scores = parsedRows.map(row => ({
      studentId: row.matchedStudent ? row.matchedStudent._id : null,
      rowData: row.rowData
    }));

    try {
      await axios.post('/mock-drives', {
        title: uploadTitle,
        testType: uploadTestType,
        batchId: selectedUploadBatch,
        maxMarks: Number(parsedMaxMarks) || 100,
        roundHeaders: parsedRoundHeaders,
        hideFromLeaderboard: uploadHideFromLeaderboard,
        scores
      });
      
      Swal.fire('Success', `${uploadTestType || 'Mock drive'} saved successfully`, 'success');
      setShowUploadModal(false);
      // Reset upload modal states
      setUploadTitle('');
      setUploadFile(null);
      setParsedRows([]);
      setParsedRoundHeaders([]);
      setUnmatchedStudents([]);
      setUploadHideFromLeaderboard(false);
      fetchMockDrives();
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Failed to save mock drive', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHideFromLeaderboard = async (drive) => {
    const nextHidden = !drive.hideFromLeaderboard;
    setTogglingHideId(drive._id);
    try {
      const { data } = await axios.put(`/mock-drives/${drive._id}`, {
        hideFromLeaderboard: nextHidden
      });
      setMockDrives(prev => prev.map(d => (
        d._id === drive._id
          ? { ...d, hideFromLeaderboard: data?.mockDrive?.hideFromLeaderboard ?? nextHidden }
          : d
      )));
      Swal.fire({
        icon: 'success',
        title: nextHidden ? 'Hidden from Leaderboard' : 'Visible on Leaderboard',
        text: nextHidden
          ? `"${drive.title}" marks are now excluded from Leaderboard rankings.`
          : `"${drive.title}" marks are now included in Leaderboard rankings.`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Could not update leaderboard visibility.', 'error');
    } finally {
      setTogglingHideId(null);
    }
  };

  const handleEditMockDrive = async (drive) => {
    const safeTitle = String(drive.title || '').replace(/"/g, '&quot;');
    const { value: formValues } = await Swal.fire({
      title: 'Edit Mock Drive Details',
      html:
        `<div class="space-y-4 text-left">
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Mock Drive Title</label>
            <input id="swal-input-title" class="swal2-input !mt-0 !mx-0 !w-full" value="${safeTitle}" placeholder="Mock Drive Title">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 mb-1">Max Marks</label>
            <input id="swal-input-maxmarks" type="number" class="swal2-input !mt-0 !mx-0 !w-full" value="${drive.maxMarks}" placeholder="Max Marks">
          </div>
          <label class="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
            <input id="swal-input-hide" type="checkbox" ${drive.hideFromLeaderboard ? 'checked' : ''} class="w-4 h-4 rounded accent-amber-600" />
            <span class="text-xs font-bold text-amber-900">Hide marks from Leaderboard (keep scores here only)</span>
          </label>
        </div>`,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Save Changes',
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b',
      preConfirm: () => {
        const title = document.getElementById('swal-input-title').value.trim();
        const maxMarks = document.getElementById('swal-input-maxmarks').value.trim();
        const hideFromLeaderboard = Boolean(document.getElementById('swal-input-hide')?.checked);
        if (!title) {
          Swal.showValidationMessage('Mock drive title is required');
          return false;
        }
        return { title, maxMarks: Number(maxMarks) || 749, hideFromLeaderboard };
      }
    });

    if (formValues) {
      try {
        await axios.put(`/mock-drives/${drive._id}`, formValues);
        Swal.fire('Updated!', 'Mock drive details updated successfully.', 'success');
        fetchMockDrives();
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Failed to update mock drive details', 'error');
      }
    }
  };

  const handleViewDetails = async (drive) => {
    setActiveMockDrive(drive);
    setShowDetailsModal(true);
    setDetailsLoading(true);
    setEditingStudentId(null);
    try {
      const { data } = await axios.get(`/mock-drives/${drive._id}/scores`);
      setScoresList(data);
    } catch (error) {
      console.error('Error fetching mock drive scores:', error);
      Swal.fire('Error', 'Could not fetch score records.', 'error');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleStartEdit = (score, dynamicRoundHeaders = []) => {
    setEditingStudentId(score.studentId?._id || score.studentId);
    if (dynamicRoundHeaders.length > 0) {
      setEditRoundScores(
        dynamicRoundHeaders.map(h => {
          const existing = (score.roundScores || []).find(item => item.name === h);
          return {
            name: h,
            score: existing?.score ?? 0,
            maxMarks: existing?.maxMarks ?? 0
          };
        })
      );
    } else {
      setEditRoundScores([]);
    }
    setEditAptitude(score.aptitude);
    setEditMcq(score.mcq);
    setEditCoding(score.coding);
    setEditTechHr(score.techHr);
    setEditHr(score.hr);
    setEditGrade(score.grade);
    setEditAttended(score.attended);
  };

  const handleUpdateScore = async (studentId) => {
    if (!activeMockDrive) return;

    const maxMarks = activeMockDrive.maxMarks || 749;
    let payload;

    if (editRoundScores.length > 0) {
      const normalizedRounds = editRoundScores.map(r => ({
        name: r.name,
        score: Number(r.score) || 0,
        maxMarks: Number(r.maxMarks) || 0
      }));
      const total = normalizedRounds.reduce((sum, r) => sum + r.score, 0);
      const roundMaxSum = normalizedRounds.reduce((sum, r) => sum + r.maxMarks, 0);
      const effMax = roundMaxSum > 0 ? roundMaxSum : maxMarks;
      const pct = effMax > 0 ? Math.round((total / effMax) * 10000) / 100 : 0;
      payload = {
        studentId,
        roundScores: normalizedRounds,
        totalMarks: total,
        percentage: pct,
        grade: editGrade,
        attended: editAttended
      };
    } else {
      const aptVal = editAptitude === null || editAptitude === '' || isNaN(editAptitude) ? null : Number(editAptitude);
      const mcqVal = editMcq === null || editMcq === '' || isNaN(editMcq) ? null : Number(editMcq);
      const codingNum = Number(editCoding) || 0;
      const techHrNum = Number(editTechHr) || 0;
      const hrNum = Number(editHr) || 0;
      const total = (aptVal || 0) + (mcqVal || 0) + codingNum + techHrNum + hrNum;
      const pctInt = Math.round((total / maxMarks) * 100);
      payload = {
        studentId,
        aptitude: aptVal,
        mcq: mcqVal,
        coding: codingNum,
        techHr: techHrNum,
        hr: hrNum,
        totalMarks: total,
        percentage: pctInt,
        grade: editGrade,
        attended: editAttended
      };
    }

    try {
      await axios.put(`/mock-drives/${activeMockDrive._id}/score`, payload);

      Swal.fire('Success', 'Student score record updated successfully.', 'success');
      setEditingStudentId(null);
      const { data } = await axios.get(`/mock-drives/${activeMockDrive._id}/scores`);
      setScoresList(data);
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Failed to update score.', 'error');
    }
  };

  const handleExportDetailsExcel = () => {
    if (!activeMockDrive || scoresList.length === 0) return;
    const dynamicRoundHeaders = Array.from(
      new Set([
        ...((activeMockDrive.roundHeaders || []).map(h => h.name)),
        ...scoresList.flatMap(s => (s.roundScores || []).map(r => r.name))
      ])
    ).filter(Boolean);
    const hasDynamic = dynamicRoundHeaders.length > 0;

    const rows = scoresList.map((score, idx) => {
      const st = score.studentId || {};
      const row = {
        'S.No.': idx + 1,
        'Student Name': st.name || 'Unknown',
        'Roll Number': st.rollNumber || 'N/A',
        'Email': st.email || ''
      };
      if (hasDynamic) {
        dynamicRoundHeaders.forEach(h => {
          const item = (score.roundScores || []).find(r => r.name === h);
          row[h] = item !== undefined && item.score !== undefined ? item.score : 0;
        });
      } else {
        row['Aptitude'] = score.aptitude ?? 0;
        row['Tech MCQ'] = score.mcq ?? 0;
        row['Coding'] = score.coding ?? 0;
        row['Tech HR'] = score.techHr ?? 0;
        row['HR'] = score.hr ?? 0;
      }
      row['Total'] = score.totalMarks ?? 0;
      row['Percentage'] = `${formatScore(score.percentage)}%`;
      row['Grade'] = score.grade || 'Fail';
      row['Attended'] = score.attended ? 'Present' : 'Absent';
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Scores');
    const safeTitle = (activeMockDrive.title || 'MockDrive').replace(/[^a-z0-9]+/gi, '_');
    XLSX.writeFile(wb, `SRSMS_${safeTitle}_Scores.xlsx`);
  };

  if (loading && batches.length === 0) return <SkeletonLoader type="card-grid" />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Mock Drive Reports</h1>
          <p className="text-slate-500 mt-1 font-medium">Upload Excel mock drives and track student placement performances</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1.5 whitespace-nowrap">
            <span>Scope:</span>
            <span className="text-slate-800 dark:text-white font-extrabold">{selectedBatchName || (batchesList.find(b => b._id === selectedBatchId)?.batchName || 'Active Batch')}</span>
          </div>

          <button 
            onClick={() => {
              setUploadTitle('');
              setUploadFile(null);
              setParsedRows([]);
              setParsedRoundHeaders([]);
              setUnmatchedStudents([]);
              setUploadHideFromLeaderboard(false);
              setShowUploadModal(true);
            }} 
            className="btn-primary flex items-center gap-2 shadow-lg shadow-emerald-500/30"
          >
            <Plus size={20} /> Upload Mock Drive / Test
          </button>
        </div>
      </div>

      {/* Mock Drives Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {mockDrives.length === 0 ? (
          <div className="col-span-full glass-panel p-12 text-center text-slate-500 dark:text-slate-400">
            <Award className="w-16 h-16 mx-auto mb-4 text-slate-400 opacity-50 animate-pulse" />
            <p className="text-xl font-bold text-slate-800 dark:text-slate-200">No mock drives uploaded</p>
            <p className="text-sm mt-1 font-medium text-slate-400">Upload your first weekly mock drive reports to see analytics here.</p>
          </div>
        ) : (
          mockDrives.map(drive => {
            const isHidden = Boolean(drive.hideFromLeaderboard);
            const isToggling = togglingHideId === drive._id;
            return (
            <div key={drive._id} className={`glass-panel p-6 flex flex-col hover:-translate-y-1 transition-transform duration-300 ${isHidden ? 'border-amber-300/80 dark:border-amber-700/60' : ''}`}>
              <div className="flex justify-between items-start gap-2 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    {drive.testType && (
                      <span className="inline-block px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                        {drive.testType}
                      </span>
                    )}
                    {isHidden && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700/60">
                        <EyeOff size={10} /> Hidden on Leaderboard
                      </span>
                    )}
                  </div>
                  <h3 className="font-extrabold text-lg text-slate-800 dark:text-white leading-snug">{drive.title}</h3>
                </div>
                <span className="px-2 py-1 text-xs font-bold rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 shrink-0">
                  MAX {drive.maxMarks}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-6">
                Uploaded on: {new Date(drive.date || drive.createdAt).toLocaleDateString()} <br />
                Created by: {drive.createdBy?.name || 'Admin'}
              </p>
              
              <div className="pt-4 border-t border-slate-100 dark:border-white/10 mt-auto flex items-center justify-between gap-2">
                <button
                  onClick={() => handleViewDetails(drive)}
                  className="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-indigo-500/20 cursor-pointer"
                >
                  <Eye size={14} /> View Scores
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => handleToggleHideFromLeaderboard(drive)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 border ${
                      isHidden
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-500/25'
                        : 'text-slate-500 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-amber-600 hover:border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                    }`}
                    title={isHidden ? 'Hidden from Leaderboard — click to show marks on Leaderboard' : 'Hide these marks from Leaderboard'}
                  >
                    {isToggling ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isHidden ? (
                      <Eye size={14} />
                    ) : (
                      <EyeOff size={14} />
                    )}
                    <span>{isHidden ? 'Hidden' : 'Hide'}</span>
                  </button>
                  <button
                    onClick={() => handleEditMockDrive(drive)}
                    className="p-2 text-slate-400 hover:text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-colors cursor-pointer"
                    title="Edit Details"
                  >
                    <Edit3 size={18} />
                  </button>
                  <button
                    onClick={() => handleDelete(drive._id)}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Upload & Matching Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[9999] p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col animate-in zoom-in duration-300">
            <div className="p-6 border-b border-slate-100 dark:border-white/10 flex justify-between items-center bg-slate-50 dark:bg-slate-950/20">
              <h2 className="text-xl font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
                <Upload className="text-emerald-500" size={24} /> Upload Mock Drive Results
              </h2>
              <button 
                onClick={() => setShowUploadModal(false)} 
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white font-extrabold text-2xl"
              >
                &times;
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Method Selector Tabs */}
              <div className="flex border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setImportMethod('googleSheet')}
                  className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${
                    importMethod === 'googleSheet'
                      ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  🔗 Google Sheet Link
                </button>
                <button
                  type="button"
                  onClick={() => setImportMethod('excel')}
                  className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${
                    importMethod === 'excel'
                      ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  📁 Upload Excel / CSV File
                </button>
              </div>

              {/* Form Input Section */}
              <form onSubmit={importMethod === 'googleSheet' ? handleGoogleSheetParse : handleExcelParse} className="space-y-4 bg-slate-50 dark:bg-slate-800/30 p-6 rounded-2xl border border-slate-100 dark:border-white/5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Test / Drive Title</label>
                    <input 
                      required 
                      type="text" 
                      placeholder="e.g. Java Coding Test 1 / Placement Drive"
                      className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all dark:text-white text-sm"
                      value={uploadTitle}
                      onChange={e => setUploadTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Test Category / Preset</label>
                    <select
                      className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all dark:text-white text-sm"
                      value={uploadTestType}
                      onChange={e => handleTestTypeChange(e.target.value)}
                    >
                      {Object.keys(TEST_HEADING_PRESETS).map(type => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Target Batch</label>
                    <select 
                      className="w-full px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all dark:text-white text-sm"
                      value={selectedUploadBatch}
                      onChange={e => setSelectedUploadBatch(e.target.value)}
                    >
                      {batches.map(b => (
                        <option key={b._id} value={b._id}>{b.batchName}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {importMethod === 'googleSheet' ? (
                  <div className="space-y-2">
                    <label className="block text-xs font-black uppercase tracking-widest text-slate-400 ml-1">
                      Google Sheet Link (Public or "Anyone with the link can view")
                    </label>
                    <div className="flex gap-3">
                      <input 
                        required
                        type="url"
                        placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit?usp=sharing"
                        className="flex-1 px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all dark:text-white text-sm"
                        value={googleSheetUrl}
                        onChange={e => setGoogleSheetUrl(e.target.value)}
                      />
                      <button 
                        type="submit" 
                        disabled={parsing}
                        className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-sm transition-colors flex items-center gap-2 shrink-0 shadow-lg shadow-emerald-500/20"
                      >
                        {parsing ? <Loader2 size={16} className="animate-spin" /> : 'Fetch & Parse Sheet'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <input 
                        type="file" 
                        accept=".xlsx,.xls,.csv"
                        onChange={e => setUploadFile(e.target.files[0])}
                        className="hidden" 
                        id="upload-mock-file"
                      />
                      <label 
                        htmlFor="upload-mock-file"
                        className="flex-1 min-w-[200px] px-4 py-3 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-center text-sm font-semibold text-slate-600 dark:text-slate-300 cursor-pointer overflow-hidden text-ellipsis whitespace-nowrap"
                      >
                        {uploadFile ? uploadFile.name : 'Choose Excel (.xlsx / .xls) or CSV File'}
                      </label>
                      <button 
                        type="submit" 
                        disabled={parsing}
                        className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-sm transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {parsing ? <Loader2 size={16} className="animate-spin" /> : 'Parse File'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Dynamic Excel Format & Column Heading Customizer (Synced to Batch Students) */}
                <div className="mt-2 p-4 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/70 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-2 flex-wrap">
                        <FileSpreadsheet size={15} className="text-emerald-500 shrink-0" />
                        <span>Dynamic Excel Format Builder</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">
                          {loadingRoster ? 'Syncing batch students...' : `${batchRoster.length} batch student(s) pre-filled`}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Customize headings below for any test type (Aptitude, Coding, MCQ, Viva, Lab, etc.) or upload any existing sheet directly — headings and max marks parse dynamically.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => fetchBatchRosterForTemplate(selectedUploadBatch)}
                        disabled={loadingRoster || !selectedUploadBatch}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        title="Sync latest enrolled students in selected batch"
                      >
                        <RefreshCw size={13} className={loadingRoster ? 'animate-spin' : ''} /> Sync Students
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadExcelFormat}
                        disabled={downloadingTemplate}
                        className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/60 text-xs font-black flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {downloadingTemplate ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                        Download Excel Format
                      </button>
                    </div>
                  </div>

                  {/* Custom Headings List */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Dynamic Score Headings ({customHeadings.length}) • Total Max: {customHeadings.reduce((s, h) => s + (Number(h.maxMarks) || 0), 0)}
                      </span>
                      <button
                        type="button"
                        onClick={handleAddDynamicHeading}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} /> Add Heading
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {customHeadings.map((h, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700/70">
                          <input
                            type="text"
                            placeholder="Heading name"
                            value={h.name}
                            onChange={e => handleUpdateDynamicHeading(idx, 'name', e.target.value)}
                            className="flex-1 min-w-0 px-2 py-1 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-white outline-none focus:border-emerald-500"
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder="Max"
                            title="Max marks for this heading"
                            value={h.maxMarks}
                            onChange={e => handleUpdateDynamicHeading(idx, 'maxMarks', e.target.value)}
                            className="w-16 px-2 py-1 text-xs font-mono font-bold text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-emerald-600 dark:text-emerald-400 outline-none focus:border-emerald-500"
                          />
                          {customHeadings.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDynamicHeading(idx)}
                              className="p-1 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                              title="Remove heading"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </form>

              {/* Parsing Results Review */}
              {parsedRows.length > 0 && (
                <div className="space-y-6">
                  {/* Summary Alert */}
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Check size={20} className="shrink-0 mt-0.5" />
                      <span className="font-bold text-sm">
                        Successfully parsed {parsedRows.length} rows. {unmatchedStudents.length} students in the database batch were not matched in the sheet (they will receive 0 marks).
                        {parsedRoundHeaders.length > 0 && (
                          <span className="flex flex-wrap gap-1.5 mt-2">
                            {parsedRoundHeaders.map((h, idx) => (
                              <span key={idx} className="px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-900/60 border border-emerald-500/30 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                {h.name}{h.maxMarks > 0 ? ` (${h.maxMarks})` : ''}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Max Marks:
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={parsedMaxMarks}
                        onChange={(e) => setParsedMaxMarks(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-20 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-400/50 text-sm font-black text-center text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Student Matching List */}
                  <div className="space-y-4">
                    <h3 className="text-lg font-extrabold text-slate-800 dark:text-white">Verify Student Mappings & Dynamic Round Headings</h3>
                    <div className="border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                      <div className="max-h-[380px] overflow-y-auto custom-scrollbar">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-black uppercase tracking-wider sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800">
                            <tr>
                              <th className="px-4 py-4">Sheet Roll No</th>
                              <th className="px-4 py-4">Sheet Student Name</th>
                              <th className="px-6 py-4 text-center">Dynamic Round Breakdown</th>
                              <th className="px-4 py-4">Match Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {parsedRows.map((row) => (
                              <tr key={row.id} className="hover:bg-indigo-500/5 dark:hover:bg-indigo-500/10 transition-colors duration-200">
                                <td className="px-4 py-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">{row.rowData.rollNumber || 'N/A'}</td>
                                <td className="px-4 py-4 text-slate-700 dark:text-slate-200 font-medium">
                                  {row.rowData.studentName || row.rowData.studentEmail || 'N/A'}
                                </td>
                                <td className="px-6 py-4 text-center">
                                  {row.rowData.roundScores && row.rowData.roundScores.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5 justify-center">
                                      {row.rowData.roundScores.map((r, idx) => (
                                        <span key={idx} className="px-2 py-1 bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700">
                                          {r.name}: <strong className="text-emerald-500">{formatScore(r.score)}</strong>{r.maxMarks ? `/${r.maxMarks}` : ''}
                                        </span>
                                      ))}
                                      <span className="px-2.5 py-1 bg-indigo-500/10 text-indigo-500 font-extrabold rounded-lg text-[11px] border border-indigo-500/20">
                                        Total: {formatScore(row.rowData.totalMarks)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-emerald-500 font-bold">
                                      Total: {formatScore(row.rowData.totalMarks)} | Grade: {row.rowData.grade}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-4">
                                  {row.matchedStudent ? (
                                    <div className="flex items-center gap-2 text-emerald-500 font-bold bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20 max-w-max">
                                      <Check size={14} /> {row.matchedStudent.name} ({row.matchedStudent.rollNumber})
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-3">
                                      <div className="flex items-center gap-1.5 text-rose-500 font-bold bg-rose-500/10 px-3 py-1.5 rounded-xl border border-rose-500/20 whitespace-nowrap">
                                        <AlertCircle size={14} /> Unmatched
                                      </div>
                                      
                                      <select 
                                        className="px-3 py-1 bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 focus:outline-none"
                                        onChange={(e) => handleManualStudentLink(row.id, e.target.value)}
                                        defaultValue=""
                                      >
                                        <option value="" disabled>Link manually...</option>
                                        {unmatchedStudents.map(s => (
                                          <option key={s._id} value={s._id}>{s.name} ({s.rollNumber})</option>
                                        ))}
                                      </select>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-4 bg-slate-50 dark:bg-slate-950/20">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={uploadHideFromLeaderboard}
                  onChange={(e) => setUploadHideFromLeaderboard(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <span>Hide marks from Leaderboard</span>
              </label>
              <div className="flex items-center gap-4 ml-auto">
                <button 
                  type="button" 
                  onClick={() => setShowUploadModal(false)} 
                  className="px-6 py-3 font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 rounded-xl transition-colors text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSaveMockDrive} 
                  disabled={saving || parsedRows.length === 0}
                  className="px-8 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/30 flex items-center gap-2 text-sm"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  Confirm & Save Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Details / Edit Scores Modal */}
      {showDetailsModal && activeMockDrive && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[9999] p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-[98vw] h-[95vh] border border-slate-200 dark:border-slate-800 flex flex-col animate-in zoom-in duration-300">
            <div className="p-6 border-b border-slate-100 dark:border-white/10 flex flex-wrap justify-between items-center gap-3 bg-slate-50 dark:bg-slate-950/20">
              <div className="flex items-center gap-2 flex-wrap">
                <Award className="text-emerald-500" size={24} />
                <h2 className="text-xl font-extrabold text-slate-800 dark:text-white">
                  {activeMockDrive.title}
                </h2>
                {activeMockDrive.testType && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                    {activeMockDrive.testType}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {scoresList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportDetailsExcel}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={14} /> Export Excel
                  </button>
                )}
                <button 
                  onClick={() => setShowDetailsModal(false)} 
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white font-extrabold text-2xl cursor-pointer"
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="flex-1 p-6 flex flex-col min-h-0">
              {detailsLoading ? (
                <div className="flex flex-col items-center justify-center py-20 space-y-4">
                  <Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
                  <p className="text-slate-500 font-semibold">Loading student score reports...</p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col min-h-0 space-y-4">
                  <div className="flex-1 flex flex-col min-h-0 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                      {(() => {
                        const dynamicRoundHeaders = Array.from(
                          new Set([
                            ...((activeMockDrive.roundHeaders || []).map(h => h.name)),
                            ...scoresList.flatMap(s => (s.roundScores || []).map(r => r.name))
                          ])
                        ).filter(Boolean);
                        const hasDynamicRounds = dynamicRoundHeaders.length > 0;

                        return (
                          <table className="w-full text-sm text-left">
                            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-black uppercase tracking-wider sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800">
                              <tr>
                                <th className="px-4 py-4">Student</th>
                                <th className="px-4 py-4">Roll Number</th>
                                {hasDynamicRounds ? (
                                  dynamicRoundHeaders.map(h => (
                                    <th key={h} className="px-4 py-4 text-center">{h}</th>
                                  ))
                                ) : (
                                  <>
                                    <th className="px-4 py-4 text-center">Aptitude</th>
                                    <th className="px-4 py-4 text-center">Tech MCQ</th>
                                    <th className="px-4 py-4 text-center">Coding</th>
                                    <th className="px-4 py-4 text-center">Tech HR</th>
                                    <th className="px-4 py-4 text-center">HR</th>
                                  </>
                                )}
                                <th className="px-4 py-4 text-center">Total</th>
                                <th className="px-4 py-4 text-center">Percentage</th>
                                <th className="px-4 py-4 text-center">Grade</th>
                                <th className="px-4 py-4 text-center">Attended</th>
                                <th className="px-4 py-4 text-center">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {scoresList.length === 0 ? (
                                <tr>
                                  <td colSpan={hasDynamicRounds ? dynamicRoundHeaders.length + 7 : 12} className="text-center py-8 text-slate-500 dark:text-slate-400">
                                    No score records found.
                                  </td>
                                </tr>
                              ) : (
                                scoresList.map((score) => {
                                  const student = score.studentId || {};
                                  const isEditing = editingStudentId === (student._id || student);

                                  if (isEditing) {
                                    return (
                                      <tr key={student._id || score._id} className="bg-indigo-50/50 dark:bg-indigo-900/10">
                                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">{student.name || 'Unknown'}</td>
                                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{student.rollNumber || 'N/A'}</td>
                                        {hasDynamicRounds ? (
                                          dynamicRoundHeaders.map(h => {
                                            const rIdx = editRoundScores.findIndex(item => item.name === h);
                                            const currVal = rIdx >= 0 ? editRoundScores[rIdx].score : 0;
                                            return (
                                              <td key={h} className="px-4 py-3 text-center">
                                                <input
                                                  type="number"
                                                  className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500"
                                                  value={currVal}
                                                  onChange={e => {
                                                    const nextVal = e.target.value === '' ? '' : Number(e.target.value);
                                                    setEditRoundScores(prev => prev.map((item, idx) =>
                                                      idx === rIdx ? { ...item, score: nextVal } : item
                                                    ));
                                                  }}
                                                />
                                              </td>
                                            );
                                          })
                                        ) : (
                                          <>
                                            <td className="px-4 py-3 text-center">
                                              <input 
                                                type="text" 
                                                placeholder="N/A"
                                                className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500" 
                                                value={editAptitude === null ? '' : editAptitude} 
                                                onChange={e => setEditAptitude(e.target.value === '' ? null : e.target.value)} 
                                              />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              <input 
                                                type="text" 
                                                placeholder="N/A"
                                                className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500" 
                                                value={editMcq === null ? '' : editMcq} 
                                                onChange={e => setEditMcq(e.target.value === '' ? null : e.target.value)} 
                                              />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              <input 
                                                type="number" 
                                                className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500" 
                                                value={editCoding} 
                                                onChange={e => setEditCoding(e.target.value)} 
                                              />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              <input 
                                                type="number" 
                                                className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500" 
                                                value={editTechHr} 
                                                onChange={e => setEditTechHr(e.target.value)} 
                                              />
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                              <input 
                                                type="number" 
                                                className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm text-center focus:ring-2 focus:ring-emerald-500" 
                                                value={editHr} 
                                                onChange={e => setEditHr(e.target.value)} 
                                              />
                                            </td>
                                          </>
                                        )}
                                        <td className="px-4 py-3 font-black text-slate-800 dark:text-slate-200 text-center">
                                          {formatScore(score.totalMarks)}
                                        </td>
                                        <td className="px-4 py-3 font-black text-emerald-500 text-center">
                                          {formatScore(
                                            (score.percentage && Number(score.percentage) > 0)
                                              ? score.percentage
                                              : (activeMockDrive?.maxMarks ? (Number(score.totalMarks || 0) / Number(activeMockDrive.maxMarks)) * 100 : 0)
                                          )}%
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                          <select 
                                            className="px-2 py-1 bg-white dark:bg-slate-800 border rounded-lg text-sm" 
                                            value={editGrade} 
                                            onChange={e => setEditGrade(e.target.value)}
                                          >
                                            <option value="A">A</option>
                                            <option value="B">B</option>
                                            <option value="C">C</option>
                                            <option value="D">D</option>
                                            <option value="Fail">Fail</option>
                                          </select>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                          <input 
                                            type="checkbox" 
                                            className="w-4 h-4 text-emerald-500 rounded focus:ring-emerald-500" 
                                            checked={editAttended} 
                                            onChange={e => setEditAttended(e.target.checked)} 
                                          />
                                        </td>
                                        <td className="px-4 py-3">
                                          <div className="flex gap-2 justify-center">
                                            <button 
                                              onClick={() => handleUpdateScore(student._id)} 
                                              className="p-1.5 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 shadow-md shadow-emerald-500/20"
                                              title="Save"
                                            >
                                              <Save size={14} />
                                            </button>
                                            <button 
                                              onClick={() => setEditingStudentId(null)} 
                                              className="p-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-300"
                                              title="Cancel"
                                            >
                                              <X size={14} />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  }

                                  return (
                                    <tr key={student._id || score._id} className="hover:bg-indigo-500/5 dark:hover:bg-indigo-500/10 transition-colors duration-200">
                                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">{student.name || 'Unknown'}</td>
                                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{student.rollNumber || 'N/A'}</td>
                                      {hasDynamicRounds ? (
                                        dynamicRoundHeaders.map(h => {
                                          const r = (score.roundScores || []).find(item => item.name === h);
                                          return (
                                            <td key={h} className="px-4 py-3 text-center font-semibold text-slate-800 dark:text-slate-200">
                                              {r !== undefined && r.score !== undefined ? formatScore(r.score) : 'N/A'}
                                            </td>
                                          );
                                        })
                                      ) : (
                                        <>
                                          <td className="px-4 py-3 text-center">{formatScore(score.aptitude)}</td>
                                          <td className="px-4 py-3 text-center">{formatScore(score.mcq)}</td>
                                          <td className="px-4 py-3 text-center">{formatScore(score.coding)}</td>
                                          <td className="px-4 py-3 text-center">{formatScore(score.techHr)}</td>
                                          <td className="px-4 py-3 text-center">{formatScore(score.hr)}</td>
                                        </>
                                      )}
                                      <td className="px-4 py-3 text-center font-bold text-indigo-500 dark:text-indigo-400">{formatScore(score.totalMarks)}</td>
                                      <td className="px-4 py-3 text-center font-bold text-emerald-500">
                                        {formatScore(
                                          (score.percentage && Number(score.percentage) > 0)
                                            ? score.percentage
                                            : (activeMockDrive?.maxMarks ? (Number(score.totalMarks || 0) / Number(activeMockDrive.maxMarks)) * 100 : 0)
                                        )}%
                                      </td>
                                      <td className="px-4 py-3 text-center font-medium">
                                        <span className={`px-2 py-0.5 rounded text-xs ${score.grade === 'Fail' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'}`}>
                                          {score.grade}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 text-center">
                                        <span className={`px-2 py-0.5 rounded text-xs ${score.attended ? 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'}`}>
                                          {score.attended ? 'Present' : 'Absent'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 text-center">
                                        <button 
                                          onClick={() => handleStartEdit(score, hasDynamicRounds ? dynamicRoundHeaders : [])} 
                                          className="p-1.5 text-indigo-500 hover:bg-indigo-500/10 rounded-lg transition-colors cursor-pointer"
                                          title="Edit Score"
                                        >
                                          <Edit3 size={14} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-white/10 flex justify-end bg-slate-50 dark:bg-slate-950/20">
              <button 
                type="button" 
                onClick={() => setShowDetailsModal(false)} 
                className="px-6 py-3 font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MockDriveManagement;
