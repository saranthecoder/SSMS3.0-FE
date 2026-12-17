import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { Users, Plus, Edit, Trash2, Loader2, Calendar, UserMinus, X, Download, Clock, RefreshCw, Search, RotateCcw, CheckCircle, Upload, FileSpreadsheet, UserCheck, AlertTriangle, ShieldCheck, BookOpen, Layers, UserPlus, Link2, Lock, Unlock, CalendarCheck, Play } from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import Loader from '../../components/Loader';
import ClusterManagerModal from '../../components/ClusterManagerModal';
import ClusterBadge from '../../components/ClusterBadge';
import * as XLSX from 'xlsx';

import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';

const BatchManagement = () => {
  const { user, fetchGlobalBatches, openTestStudentNewTab } = useAuth();
  const { selectedBatchId, selectedBatchName } = useGlobalBatch();
  const [batches, setBatches] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    batchName: '', description: '', startDate: '', endDate: '', status: 'Upcoming', checkInTime: '09:00', checkOutTime: '23:59', mentorId: '',
    requiredPresentHours: 4, maxValidHours: 10,
    onsiteMinHours: 4, onsiteMaxHours: 10,
    wfhMinHours: 4, wfhMaxHours: 10
  });
  const [editingId, setEditingId] = useState(null);

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  
  // Student Modal State
  const [showStudentsModal, setShowStudentsModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchStudents, setBatchStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [modalStudentSearch, setModalStudentSearch] = useState('');
  const [clusterModalBatch, setClusterModalBatch] = useState(null);

  // Import / Add Student Modal State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [importMode, setImportMode] = useState('single'); // 'single' or 'bulk'
  const [singleStudent, setSingleStudent] = useState({ name: '', rollNumber: '', email: '', password: '' });
  const [singleSaving, setSingleSaving] = useState(false);
  const [parsedStudents, setParsedStudents] = useState([]);
  const [uploadFileName, setUploadFileName] = useState('');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [fetchingSheet, setFetchingSheet] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewFilter, setPreviewFilter] = useState('all'); // all, valid, invalid

  const fetchBatches = async () => {
    try {
      const { data } = await axios.get('/batches');
      setBatches(data);
    } catch (error) {
      console.error('Error fetching batches:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMentors = async () => {
    try {
      const { data } = await axios.get('/mentors');
      setMentors(data);
    } catch (error) {
      console.error('Error fetching mentors:', error);
    }
  };

  const [testingBatchId, setTestingBatchId] = useState('');
  const handleTestBatchStudent = (batch) => {
    if (!batch?._id || testingBatchId) return;
    setTestingBatchId(batch._id);
    const opened = openTestStudentNewTab(batch._id);
    if (!opened) {
      Swal.fire('Pop-up Blocked', 'Please allow pop-ups in your browser to open SaRu AI - student in a new tab.', 'info');
    }
    setTimeout(() => setTestingBatchId(''), 400);
  };

  useEffect(() => {
    fetchBatches();
    fetchMentors();
  }, []);

  const handleEdit = (batch) => {
    let formattedStartDate = '';
    let formattedEndDate = '';
    
    try {
      if (batch.startDate) formattedStartDate = new Date(batch.startDate).toISOString().split('T')[0];
    } catch (e) {
      console.warn("Invalid start date", batch.startDate);
    }
    
    try {
      if (batch.endDate) formattedEndDate = new Date(batch.endDate).toISOString().split('T')[0];
    } catch (e) {
      console.warn("Invalid end date", batch.endDate);
    }

    setFormData({
      batchName: batch.batchName || '',
      panelName: batch.panelName || '',
      panelSubheading: batch.panelSubheading || '',
      description: batch.description || '',
      startDate: formattedStartDate,
      endDate: formattedEndDate,
      status: batch.status || 'Upcoming',
      checkInTime: batch.checkInTime || '09:00',
      checkOutTime: batch.checkOutTime || '23:59',
      autoCheckOutTime: batch.autoCheckOutTime || '23:59',
      autoCheckOutEnabled: batch.autoCheckOutEnabled !== undefined ? batch.autoCheckOutEnabled : true,
      mentorId: batch.mentorId?._id || batch.mentorId || '',
      requiredPresentHours: batch.requiredPresentHours !== undefined ? batch.requiredPresentHours : 4,
      maxValidHours: batch.maxValidHours !== undefined ? batch.maxValidHours : 10,
      onsiteMinHours: batch.onsiteMinHours !== undefined ? batch.onsiteMinHours : (batch.requiredPresentHours !== undefined ? batch.requiredPresentHours : 4),
      onsiteMaxHours: batch.onsiteMaxHours !== undefined ? batch.onsiteMaxHours : (batch.maxValidHours !== undefined ? batch.maxValidHours : 10),
      wfhMinHours: batch.wfhMinHours !== undefined ? batch.wfhMinHours : 4,
      wfhMaxHours: batch.wfhMaxHours !== undefined ? batch.wfhMaxHours : 10
    });
    setEditingId(batch._id);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formData,
        mentorId: formData.mentorId || null
      };

      if (editingId) {
        await axios.put(`/batches/${editingId}`, payload);
      } else {
        await axios.post('/batches', payload);
      }
      setShowModal(false);
      setFormData({
        batchName: '', panelName: '', panelSubheading: '', description: '', startDate: '', endDate: '', status: 'Upcoming',
        checkInTime: '09:00', checkOutTime: '23:59', autoCheckOutTime: '23:59', autoCheckOutEnabled: true, mentorId: '',
        requiredPresentHours: 4, maxValidHours: 10,
        onsiteMinHours: 4, onsiteMaxHours: 10,
        wfhMinHours: 4, wfhMaxHours: 10
      });
      setEditingId(null);
      fetchBatches();
      if (fetchGlobalBatches) fetchGlobalBatches();
    } catch (error) {
      console.error('Error saving batch:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete it!'
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(`/batches/${id}`);
        fetchBatches();
        if (fetchGlobalBatches) fetchGlobalBatches();
        Swal.fire('Deleted!', 'The batch has been deleted.', 'success');
      } catch (error) {
        Swal.fire('Error', 'Could not delete batch.', 'error');
      }
    }
  };

  const handleCloseBatch = async (batch) => {
    let todayStr = new Date().toISOString().split('T')[0];
    const { value: formValues } = await Swal.fire({
      title: 'Close Batch',
      html: `
        <div class="text-left text-xs font-semibold space-y-3">
          <p class="text-slate-600 dark:text-slate-300">Are you sure you want to close batch <b>"${batch.batchName}"</b>? Once closed, this batch will be marked as Completed across the application.</p>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-200 mb-1">Set Close Batch Date:</label>
            <input id="swal-close-date" type="date" value="${todayStr}" class="w-full px-3 py-2 border rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white" />
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, Close Batch',
      focusConfirm: false,
      preConfirm: () => {
        const dateVal = document.getElementById('swal-close-date').value;
        if (!dateVal) {
          Swal.showValidationMessage('Please select a close date');
          return false;
        }
        return dateVal;
      }
    });

    if (formValues) {
      try {
        await axios.put(`/batches/${batch._id}/close`, {
          closeDate: formValues,
          status: 'Completed'
        });
        Swal.fire('Batch Closed', `Batch "${batch.batchName}" has been successfully closed.`, 'success');
        fetchBatches();
        if (fetchGlobalBatches) fetchGlobalBatches();
      } catch (err) {
        Swal.fire('Error', err.response?.data?.message || 'Failed to close batch', 'error');
      }
    }
  };

  const handleEditCloseDate = async (batch) => {
    let currentEndDate = '';
    try {
      if (batch.endDate) currentEndDate = new Date(batch.endDate).toISOString().split('T')[0];
    } catch (e) {}

    const { value: newDate } = await Swal.fire({
      title: 'Edit Close Batch Date',
      html: `
        <div class="text-left text-xs font-semibold space-y-3">
          <p class="text-slate-600 dark:text-slate-300">Update the scheduled completion / close date for <b>"${batch.batchName}"</b>:</p>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-200 mb-1">Close Batch Date:</label>
            <input id="swal-edit-close-date" type="date" value="${currentEndDate}" class="w-full px-3 py-2 border rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white" />
          </div>
          <p class="text-[11px] text-slate-400">Note: If set to today or a past date, the batch will close automatically.</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Update Date',
      preConfirm: () => {
        const val = document.getElementById('swal-edit-close-date').value;
        if (!val) {
          Swal.showValidationMessage('Please select a valid date');
          return false;
        }
        return val;
      }
    });

    if (newDate) {
      try {
        await axios.put(`/batches/${batch._id}`, {
          endDate: newDate
        });
        Swal.fire('Updated', 'Close batch date updated successfully.', 'success');
        fetchBatches();
        if (fetchGlobalBatches) fetchGlobalBatches();
      } catch (err) {
        Swal.fire('Error', err.response?.data?.message || 'Failed to update close date', 'error');
      }
    }
  };

  const handleReopenBatch = async (batch) => {
    const defaultEnd = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const { value: newEndDate } = await Swal.fire({
      title: 'Reopen Batch',
      html: `
        <div class="text-left text-xs font-semibold space-y-3">
          <p class="text-slate-600 dark:text-slate-300">Reopen batch <b>"${batch.batchName}"</b> as Active. Please set a future close date:</p>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-200 mb-1">New Close Date:</label>
            <input id="swal-reopen-date" type="date" value="${defaultEnd}" class="w-full px-3 py-2 border rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white" />
          </div>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Reopen Batch',
      preConfirm: () => {
        const val = document.getElementById('swal-reopen-date').value;
        if (!val || new Date(val) <= new Date()) {
          Swal.showValidationMessage('Please select a future date to reopen');
          return false;
        }
        return val;
      }
    });

    if (newEndDate) {
      try {
        await axios.put(`/batches/${batch._id}`, {
          status: 'Active',
          endDate: newEndDate
        });
        Swal.fire('Reopened!', `Batch "${batch.batchName}" is now Active.`, 'success');
        fetchBatches();
        if (fetchGlobalBatches) fetchGlobalBatches();
      } catch (err) {
        Swal.fire('Error', err.response?.data?.message || 'Failed to reopen batch', 'error');
      }
    }
  };

  const handleDownloadReport = async (batchId, batchName) => {
    try {
      const { data } = await axios.get(`/batches/${batchId}/report`);
      
      if (!data || data.length === 0) {
        Swal.fire('No Data', 'There are no students joined in this batch yet.', 'info');
        return;
      }

      const worksheet = XLSX.utils.json_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Batch Report");
      XLSX.writeFile(workbook, `${batchName.replace(/\s+/g, '_')}_Report.xlsx`);

    } catch (error) {
      console.error('Error downloading report:', error);
      Swal.fire('Error', 'Could not download the report.', 'error');
    }
  };

  const openStudentsModal = async (batch) => {
    setSelectedBatch(batch);
    setModalStudentSearch('');
    setShowStudentsModal(true);
    setStudentsLoading(true);
    try {
      const { data } = await axios.get(`/enrollments/batch/${batch._id}`);
      setBatchStudents(data);
    } catch (error) {
      console.error('Error fetching students:', error);
    } finally {
      setStudentsLoading(false);
    }
  };

  const handleRemoveStudent = async (enrollmentId) => {
    const result = await Swal.fire({
      title: 'Remove student?',
      text: "This student will be removed from the batch.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, remove them!'
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(`/enrollments/${enrollmentId}`);
        setBatchStudents(prev => prev.filter(enr => enr._id !== enrollmentId));
        Swal.fire('Removed!', 'The student has been removed from the batch.', 'success');
      } catch (error) {
        Swal.fire('Error', 'Could not remove student.', 'error');
      }
    }
  };

  // Excel Bulk Upload Logic
  const handleDownloadTemplate = () => {
    const sampleData = [
      { 'Name': 'John Doe', 'Register Number': 'REG2026001', 'Password': 'Password@123', 'Email': 'reg2026001@student.ssms' },
      { 'Name': 'Jane Smith', 'Register Number': 'REG2026002', 'Password': 'Password@123', 'Email': 'reg2026002@student.ssms' }
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleData);
    XLSX.utils.book_append_sheet(wb, ws, 'Student Template');
    XLSX.writeFile(wb, 'students_import_template.xlsx');
  };

  const handleOpenUploadModal = (batch, defaultMode = 'single') => {
    setSelectedBatch(batch);
    setParsedStudents([]);
    setUploadFileName('');
    setImportMode(defaultMode);
    setSingleStudent({ name: '', rollNumber: '', email: '', password: '' });
    setShowUploadModal(true);
  };

  const handleSingleStudentSubmit = async (e) => {
    e.preventDefault();
    if (!singleStudent.name.trim() || !singleStudent.rollNumber.trim()) {
      return Swal.fire('Error', 'Please provide both Student Name and Register / Roll Number.', 'error');
    }

    setSingleSaving(true);
    try {
      const studentData = {
        name: singleStudent.name.trim(),
        rollNumber: singleStudent.rollNumber.trim(),
        email: singleStudent.email.trim() || `${singleStudent.rollNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}@student.ssms`,
        password: singleStudent.password.trim() || `${singleStudent.rollNumber.trim()}@123`
      };

      const { data } = await axios.post(`/batches/${selectedBatch._id}/bulk-upload-students`, {
        students: [studentData]
      });

      if (data.errors && data.errors.length > 0) {
        Swal.fire('Warning', data.errors.join('<br/>'), 'warning');
      } else {
        Swal.fire({
          title: 'Student Added!',
          text: `Successfully added ${singleStudent.name} (${singleStudent.rollNumber}) to ${selectedBatch.batchName}.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
        setSingleStudent({ name: '', rollNumber: '', email: '', password: '' });
        fetchBatches();
        if (showStudentsModal && selectedBatch) {
          openStudentsModal(selectedBatch);
        }
      }
    } catch (error) {
      console.error('Single student add error:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to add student to batch', 'error');
    } finally {
      setSingleSaving(false);
    }
  };

  const processRawData = (rawData) => {
    const seenRegs = new Set();
    return rawData.map((row, idx) => {
      const name = (row['Name'] || row['name'] || '').toString().trim();
      const rollNumber = (row['Register Number'] || row['registerNumber'] || row['Roll Number'] || row['rollNumber'] || '').toString().trim();
      const password = (row['Password'] || row['password'] || '').toString().trim();

      let status = 'Valid';
      let message = 'Ready to import';

      if (!name || !rollNumber) {
        status = 'Invalid';
        message = 'Missing Name or Register Number';
      } else if (seenRegs.has(rollNumber)) {
        status = 'Warning';
        message = 'Duplicate Register Number in data';
      } else {
        seenRegs.add(rollNumber);
      }

      return {
        rowId: idx + 1,
        name,
        rollNumber,
        password: password || `${rollNumber}@123`,
        status,
        message
      };
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadFileName(file.name);
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rawData = XLSX.utils.sheet_to_json(ws, { defval: '' });

        const processed = processRawData(rawData);
        setParsedStudents(processed);
      } catch (error) {
        console.error('File parse error:', error);
        Swal.fire('Error', 'Failed to parse Excel file. Please use the downloaded template.', 'error');
      }
    };

    reader.readAsBinaryString(file);
  };

  const handleFetchGoogleSheet = async (e) => {
    e.preventDefault();
    if (!googleSheetUrl || !googleSheetUrl.trim()) {
      return Swal.fire('Error', 'Please enter a valid Google Sheet URL', 'error');
    }

    setFetchingSheet(true);
    try {
      const { data } = await axios.post('/batches/fetch-google-sheet', { url: googleSheetUrl.trim() });
      if (data.data && data.data.length > 0) {
        const processed = processRawData(data.data);
        setParsedStudents(processed);
        setUploadFileName(`Google Sheet (${data.count} rows)`);
        Swal.fire({
          title: 'Google Sheet Loaded!',
          text: `Successfully extracted ${data.count} student records from Google Sheet. Review the preview below.`,
          icon: 'success',
          timer: 2000,
          showConfirmButton: false
        });
      } else {
        Swal.fire('Warning', 'No student records found in the Google Sheet.', 'warning');
      }
    } catch (error) {
      console.error('Google sheet fetch error:', error);
      Swal.fire({
        title: 'Publish Sheet Required',
        html: `
          <div className="text-left space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <p>Google Sheets requires public web publishing permission to extract data via link.</p>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/50 rounded-xl space-y-1 text-xs">
              <p className="font-bold text-indigo-800 dark:text-indigo-300">Easy Fix (Takes 5 seconds):</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>In Google Sheets, click <strong>File → Share → Publish to web</strong></li>
                <li>Select <strong>Comma-separated values (.csv)</strong> and click <strong>Publish</strong></li>
                <li>Copy and paste that published link here!</li>
              </ol>
            </div>
            <p className="text-xs text-slate-500">Or click <strong>File → Download → Microsoft Excel (.xlsx)</strong> in Google Sheets and use <strong>Choose Excel File</strong> above.</p>
          </div>
        `,
        icon: 'info',
        confirmButtonText: 'Got it'
      });
    } finally {
      setFetchingSheet(false);
    }
  };

  const handleConfirmBulkUpload = async () => {
    const validRows = parsedStudents.filter(s => s.status !== 'Invalid');

    if (validRows.length === 0) {
      return Swal.fire('Warning', 'No valid student records found to import.', 'warning');
    }

    setIsUploading(true);
    try {
      const { data } = await axios.post(`/batches/${selectedBatch._id}/bulk-upload-students`, {
        students: validRows
      });

      Swal.fire({
        title: 'Bulk Upload Complete',
        html: `
          <div className="text-left space-y-2 text-sm">
            <p><strong>Total Processed:</strong> ${data.total}</p>
            <p className="text-emerald-400"><strong>New Student Accounts:</strong> ${data.createdCount}</p>
            <p className="text-indigo-400"><strong>Enrolled in Batch:</strong> ${data.enrolledCount}</p>
            ${data.errors?.length > 0 ? `<p className="text-rose-400"><strong>Errors:</strong> ${data.errors.length}</p>` : ''}
          </div>
        `,
        icon: 'success'
      });

      setShowUploadModal(false);
      setParsedStudents([]);
      fetchBatches();
      if (showStudentsModal && selectedBatch) {
        openStudentsModal(selectedBatch);
      }
    } catch (error) {
      console.error('Bulk upload error:', error);
      Swal.fire('Upload Failed', error.response?.data?.message || 'Failed to upload students', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('All');
  };

  const filteredBatches = batches.filter(batch => {
    const matchesSearch = 
      (batch.batchName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
      (batch.description || '').toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = 
      statusFilter === 'All' || 
      batch.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const validPreviewCount = parsedStudents.filter(s => s.status === 'Valid').length;
  const warningPreviewCount = parsedStudents.filter(s => s.status === 'Warning').length;
  const invalidPreviewCount = parsedStudents.filter(s => s.status === 'Invalid').length;

  const filteredPreviewStudents = parsedStudents.filter(s => {
    if (previewFilter === 'valid') return s.status === 'Valid' || s.status === 'Warning';
    if (previewFilter === 'invalid') return s.status === 'Invalid';
    return true;
  });

  if (loading) return <SkeletonLoader type="card-grid" />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="text-indigo-500" size={28} />
            Batch & Student Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Assign mentors to batches and bulk import students using Excel</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={handleDownloadTemplate} className="px-4 py-2.5 bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-xl text-sm font-medium flex items-center gap-2 border border-slate-700/60 shadow-sm transition-all cursor-pointer">
            <FileSpreadsheet size={18} className="text-emerald-400" /> Excel Template
          </button>
          {user?.role === 'admin' && (
            <button onClick={() => {
              setFormData({
                batchName: '', description: '', startDate: '', endDate: '', status: 'Upcoming', checkInTime: '09:00', checkOutTime: '23:59', autoCheckOutTime: '23:59', autoCheckOutEnabled: true, mentorId: '',
                requiredPresentHours: 4, maxValidHours: 10,
                onsiteMinHours: 4, onsiteMaxHours: 10,
                wfhMinHours: 4, wfhMaxHours: 10
              });
              setEditingId(null);
              setShowModal(true);
            }} className="btn-primary flex items-center gap-2 cursor-pointer">
              <Plus size={20} /> Create Batch
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm">
        <div className="relative w-full sm:w-auto sm:flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            type="text" 
            placeholder="Search batch name or description..."
            className="input-field pl-9 py-1.5 text-sm w-full"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <button
          onClick={fetchBatches}
          disabled={loading}
          className="p-1.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          title="Refresh Data"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>

        <select 
          className="input-field py-1.5 text-sm w-full sm:w-auto min-w-[140px]"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Upcoming">Upcoming</option>
          <option value="Completed">Completed</option>
        </select>

        <div className="px-3 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1.5 whitespace-nowrap">
          <span>Active Scope:</span>
          <span className="text-slate-800 dark:text-white font-extrabold">{selectedBatchName || 'None'}</span>
        </div>

        <button 
          onClick={handleResetFilters}
          className="px-3 py-1.5 flex items-center justify-center gap-1.5 font-medium text-sm text-rose-600 bg-rose-50 dark:bg-rose-900/20 rounded-lg hover:bg-rose-100 transition-colors border border-rose-100 dark:border-rose-800/50 whitespace-nowrap cursor-pointer w-full sm:w-auto sm:ml-auto"
          title="Reset Filters"
        >
          <RotateCcw size={14} /> Reset
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredBatches.length === 0 ? (
          <div className="col-span-full glass-panel p-12 text-center text-slate-500 dark:text-slate-400">
            <CheckCircle className="w-16 h-16 mx-auto mb-4 text-emerald-400 opacity-50" />
            <p className="text-xl font-bold text-slate-800 dark:text-slate-200">No batches found</p>
            <p className="text-sm mt-1 font-medium">Try adjusting your filters or search term.</p>
          </div>
        ) : (
          filteredBatches.map((batch) => {
            const isCurrentBatch = selectedBatchId && batch._id.toString() === selectedBatchId.toString();
            const isClosed = (batch.status || '').toLowerCase() === 'completed' || (batch.endDate && new Date(batch.endDate) <= new Date());
            return (
            <div key={batch._id} className={`glass-panel p-5 card-hover flex flex-col justify-between gap-3.5 ${isCurrentBatch ? 'ring-2 ring-indigo-500 shadow-indigo-500/20 shadow-lg' : ''}`}>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 text-[11px] font-black rounded-full inline-flex items-center gap-1 whitespace-nowrap ${
                      isClosed
                        ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60'
                        : batch.status === 'Active'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                    }`}>
                      {isClosed && <Lock size={11} />}
                      {isClosed ? 'Closed' : batch.status}
                    </span>
                    {isCurrentBatch && (
                      <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white rounded-md whitespace-nowrap shadow-xs">
                        Active Scope
                      </span>
                    )}
                  </div>
                  <h3
                    className="font-extrabold text-base sm:text-lg text-slate-800 dark:text-slate-100 leading-snug line-clamp-1"
                    title={batch.batchName}
                  >
                    {batch.batchName}
                  </h3>
                </div>

                <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm leading-snug line-clamp-2 min-h-[2.35rem]" title={batch.description}>
                  {batch.description || 'Active training batch.'}
                </p>

                {/* Assigned Mentor Badge */}
                <div className="px-3 py-2 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-xl border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <UserCheck size={15} className="text-indigo-500 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">Assigned Mentor:</span>
                  </div>
                  <span className="font-bold text-indigo-700 dark:text-indigo-300 truncate">
                    {batch.mentorId?.name || 'Unassigned'}
                  </span>
                </div>

                {/* Attendance Hours Limits Badge */}
                <div className="grid grid-cols-2 divide-x divide-slate-200/80 dark:divide-slate-700/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40 py-2 px-3 rounded-xl border border-slate-100 dark:border-slate-800/60">
                  <div className="pr-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">On-Site Policy</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">≥{batch.onsiteMinHours !== undefined ? batch.onsiteMinHours : (batch.requiredPresentHours !== undefined ? batch.requiredPresentHours : 8)}h</span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold">≤{batch.onsiteMaxHours !== undefined ? batch.onsiteMaxHours : (batch.maxValidHours !== undefined ? batch.maxValidHours : 10)}h</span>
                  </div>
                  <div className="pl-3">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">WFH Policy</span>
                    <span className="text-sky-600 dark:text-sky-400 font-bold">≥{batch.wfhMinHours !== undefined ? batch.wfhMinHours : 8}h</span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold">≤{batch.wfhMaxHours !== undefined ? batch.wfhMaxHours : 10}h</span>
                  </div>
                </div>

                {/* Compact Schedule Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Calendar size={13} className="text-slate-400 shrink-0" />
                    <span className="font-medium">{new Date(batch.startDate).toLocaleDateString()}</span>
                    <span className="text-slate-400">→</span>
                    <span className={isClosed ? 'text-red-600 dark:text-red-400 font-bold' : 'font-medium'}>
                      {new Date(batch.endDate).toLocaleDateString()}
                    </span>
                    {user?.role === 'admin' && (
                      <button 
                        onClick={() => handleEditCloseDate(batch)} 
                        title="Edit Close Batch Date"
                        className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-indigo-500 cursor-pointer"
                      >
                        <Edit size={11} />
                      </button>
                    )}
                  </div>
                  {(batch.checkInTime || batch.checkOutTime) && (
                    <div className="flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/60 px-2 py-0.5 rounded-md">
                      <Clock size={12} className="text-slate-400 shrink-0" />
                      <span>{batch.checkInTime || '--:--'} - {batch.checkOutTime || '--:--'}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
                <div className={`grid gap-2 w-full ${user?.role === 'admin' ? 'grid-cols-3 mb-2.5' : 'grid-cols-[1fr_1fr_auto] mb-2.5'}`}>
                  <button
                    onClick={() => openStudentsModal(batch)}
                    className="py-2 px-2 bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0"
                  >
                    <Users size={14} className="shrink-0" /> <span className="truncate">Students</span>
                  </button>
                  <button
                    onClick={() => setClusterModalBatch(batch)}
                    className="py-2 px-2 bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/35 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-purple-200 dark:border-purple-800/60 cursor-pointer whitespace-nowrap min-w-0"
                    title="Divide batch into Clusters (Cluster A, Cluster B...)"
                  >
                    <Layers size={14} className="shrink-0" /> <span className="truncate">Clusters</span>
                  </button>
                  {user?.role === 'admin' ? (
                    <button
                      onClick={() => handleOpenUploadModal(batch)}
                      className="py-2 px-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-indigo-200 dark:border-indigo-800 cursor-pointer whitespace-nowrap min-w-0"
                    >
                      <Upload size={14} className="shrink-0" /> <span className="truncate">Bulk Excel</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleDownloadReport(batch._id, batch.batchName)}
                      className="py-2 px-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 rounded-lg text-xs font-bold flex items-center justify-center transition-colors border border-emerald-200 dark:border-emerald-800 cursor-pointer shrink-0"
                      title="Download Report"
                    >
                      <Download size={14} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleTestBatchStudent(batch)}
                  disabled={testingBatchId === batch._id}
                  className="w-full mb-2.5 py-2 px-3 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  title="Open the live Student Panel as SaRu AI - student for this batch"
                >
                  <Play size={13} />
                  {testingBatchId === batch._id ? 'Opening SaRu AI - student...' : 'Test Student Panel (SaRu AI - student)'}
                </button>

              {user?.role === 'admin' && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                  <button onClick={() => handleEdit(batch)} className="text-indigo-600 hover:text-indigo-700 p-1.5 rounded-md hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer">
                    <Edit size={13} /> Edit
                  </button>

                  {isClosed ? (
                    <button
                      onClick={() => handleReopenBatch(batch)}
                      className="text-emerald-600 hover:text-emerald-700 p-1.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                      title="Reopen Batch as Active"
                    >
                      <Unlock size={13} /> Reopen
                    </button>
                  ) : (
                    <button
                      onClick={() => handleCloseBatch(batch)}
                      className="text-amber-600 hover:text-red-600 p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center gap-1 text-xs font-bold cursor-pointer"
                      title="Close Batch"
                    >
                      <Lock size={13} /> Close Batch
                    </button>
                  )}

                  <button
                    onClick={() => handleEditCloseDate(batch)}
                    className="text-slate-600 dark:text-slate-300 hover:text-indigo-600 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    title="Edit Close Batch Date"
                  >
                    <CalendarCheck size={13} /> Close Date
                  </button>

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      onClick={() => handleDownloadReport(batch._id, batch.batchName)}
                      className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 p-1.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                      title="Download Report"
                    >
                      <Download size={15} />
                    </button>
                    <button onClick={() => handleDelete(batch._id)} className="text-red-500 hover:text-red-600 p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer" title="Delete Batch">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      }))}
      </div>

      {/* Create / Edit Batch Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 font-bold">
                  <Layers size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 dark:text-white">
                    {editingId ? 'Edit Batch Configuration' : 'Create New Training Batch'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Set up custom portal branding, schedules, and attendance rules.</p>
                </div>
              </div>
              <button 
                onClick={() => setShowModal(false)} 
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form Scroll Container */}
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-left custom-scrollbar">
              {/* Section 1: Basic & Branding */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <BookOpen size={14} /> 1. Batch & Portal Branding
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Batch Name *</label>
                    <input 
                      required 
                      type="text" 
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none transition-all dark:text-white text-sm font-semibold" 
                      value={formData.batchName} 
                      onChange={e => setFormData({...formData, batchName: e.target.value})} 
                      placeholder="e.g. FullStack Java 2026 Batch A" 
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Assign Mentor</label>
                    <select 
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none transition-all dark:text-white text-sm cursor-pointer"
                      value={formData.mentorId}
                      onChange={e => setFormData({...formData, mentorId: e.target.value})}
                    >
                      <option value="">-- No Mentor Assigned --</option>
                      {mentors.map(m => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.email})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Panel Main Heading (Acronym)</label>
                    <input 
                      type="text" 
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none transition-all dark:text-white text-sm placeholder:text-slate-500 font-extrabold" 
                      value={formData.panelName || ''} 
                      onChange={e => setFormData({...formData, panelName: e.target.value})} 
                      placeholder="e.g. PSMS (Default: SRSMS)" 
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Panel Subheading (Full System Name)</label>
                    <input 
                      type="text" 
                      className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none transition-all dark:text-white text-sm placeholder:text-slate-500" 
                      value={formData.panelSubheading || ''} 
                      onChange={e => setFormData({...formData, panelSubheading: e.target.value})} 
                      placeholder="e.g. SaRu Student's Management System" 
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description *</label>
                  <textarea 
                    required 
                    rows="2" 
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none transition-all dark:text-white text-sm" 
                    value={formData.description} 
                    onChange={e => setFormData({...formData, description: e.target.value})} 
                    placeholder="Short description of batch curriculum and timing"
                  />
                </div>
              </div>

              {/* Section 2: Dates & Attendance Times */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-emerald-500 flex items-center gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <Calendar size={14} /> 2. Schedule & Daily Attendance Timings
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Start Date *</label>
                    <input required type="date" className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-xs text-slate-800 dark:text-white" value={formData.startDate} onChange={e => setFormData({...formData, startDate: e.target.value})} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">End / Close Date *</label>
                    <input required type="date" className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-xs text-slate-800 dark:text-white" value={formData.endDate} onChange={e => setFormData({...formData, endDate: e.target.value})} />
                    <p className="text-[10px] text-slate-400 mt-0.5">Closes automatically on deadline</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Check-in Time</label>
                    <input type="time" className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-xs text-slate-800 dark:text-white" value={formData.checkInTime} onChange={e => setFormData({...formData, checkInTime: e.target.value})} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Check-out Time</label>
                    <input type="time" className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-xs text-slate-800 dark:text-white" value={formData.checkOutTime} onChange={e => setFormData({...formData, checkOutTime: e.target.value})} />
                  </div>
                </div>

                {/* Automated Daily Auto Check-Out Setup */}
                <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 cursor-pointer" htmlFor="autoCheckOutEnabled">
                      <Clock size={15} /> Automated Daily Auto Check-Out Rule
                    </label>
                    <input
                      type="checkbox"
                      id="autoCheckOutEnabled"
                      checked={formData.autoCheckOutEnabled !== false}
                      onChange={e => setFormData({ ...formData, autoCheckOutEnabled: e.target.checked })}
                      className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 border-slate-300 cursor-pointer"
                    />
                  </div>
                  {formData.autoCheckOutEnabled !== false && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="sm:w-48">
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                          Auto Check-Out Cutoff Time
                        </label>
                        <input 
                          type="time" 
                          className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white outline-none focus:border-amber-500 font-bold" 
                          value={formData.autoCheckOutTime || '23:59'} 
                          onChange={e => setFormData({ ...formData, autoCheckOutTime: e.target.value })} 
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex-1 leading-relaxed">
                        Students who forget to check out at the end of the day will be automatically checked out by the system at this cutoff time daily.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 3: Attendance Thresholds & Status */}
              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-purple-500 flex items-center gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <CheckCircle size={14} /> 3. Attendance Policies (On-Site & WFH) & Batch Status
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1">On-Site Min Hours (Present) *</label>
                    <input 
                      required 
                      type="number" 
                      min="1" 
                      max="24" 
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-sm text-slate-800 dark:text-white font-bold" 
                      value={formData.onsiteMinHours} 
                      onChange={e => setFormData({
                        ...formData, 
                        onsiteMinHours: Number(e.target.value),
                        requiredPresentHours: Number(e.target.value)
                      })} 
                      placeholder="4"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Min physical office hours for Present (default: 4)</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">On-Site Max Valid Hours *</label>
                    <input 
                      required 
                      type="number" 
                      min="1" 
                      max="24" 
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-sm text-slate-800 dark:text-white font-bold" 
                      value={formData.onsiteMaxHours} 
                      onChange={e => setFormData({
                        ...formData, 
                        onsiteMaxHours: Number(e.target.value),
                        maxValidHours: Number(e.target.value)
                      })} 
                      placeholder="10"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Hours above this set to Invalid (default: 10)</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-sky-50/50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-sky-100 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-bold text-sky-700 dark:text-sky-400 mb-1">WFH Min Hours (Present) *</label>
                    <input 
                      required 
                      type="number" 
                      min="1" 
                      max="24" 
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-sm text-slate-800 dark:text-white font-bold" 
                      value={formData.wfhMinHours} 
                      onChange={e => setFormData({...formData, wfhMinHours: Number(e.target.value)})} 
                      placeholder="4"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Min remote work hours for Present (default: 4)</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">WFH Max Valid Hours *</label>
                    <input 
                      required 
                      type="number" 
                      min="1" 
                      max="24" 
                      className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-sm text-slate-800 dark:text-white font-bold" 
                      value={formData.wfhMaxHours} 
                      onChange={e => setFormData({...formData, wfhMaxHours: Number(e.target.value)})} 
                      placeholder="10"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">WFH hours above this set to Invalid (default: 10)</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Batch Status</label>
                  <select 
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-indigo-500 outline-none text-sm text-slate-800 dark:text-white cursor-pointer font-bold" 
                    value={formData.status} 
                    onChange={e => setFormData({...formData, status: e.target.value})}
                  >
                    <option value="Upcoming">Upcoming</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex gap-3 justify-end shrink-0">
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)} 
                  className="px-5 py-2.5 rounded-xl font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={saving} 
                  className="px-6 py-2.5 rounded-xl font-extrabold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 text-xs transition-all hover:scale-[1.02] cursor-pointer"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : null}
                  {saving ? 'Saving Batch...' : (editingId ? 'Update Batch' : 'Create Batch')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Students in Batch Modal */}
      {showStudentsModal && selectedBatch && (() => {
        const q = modalStudentSearch.trim().toLowerCase();
        const visibleStudents = !q
          ? batchStudents
          : batchStudents.filter(enr =>
              (enr.studentId?.name || '').toLowerCase().includes(q) ||
              (enr.studentId?.rollNumber || '').toLowerCase().includes(q) ||
              (enr.studentId?.email || '').toLowerCase().includes(q) ||
              (enr.clusterId?.name || enr.clusterNameSnapshot || '').toLowerCase().includes(q)
            );

        return (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 w-full max-w-3xl flex flex-col max-h-[85vh] rounded-3xl overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 bg-slate-50 dark:bg-slate-800/70 shrink-0">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                    <Users size={20} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate" title={`Students in ${selectedBatch.batchName}`}>
                      Students in {selectedBatch.batchName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Total Enrolled: <span className="font-bold text-indigo-600 dark:text-indigo-400">{batchStudents.length}</span> students
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {user?.role === 'admin' && (
                    <>
                      <button
                        onClick={() => handleOpenUploadModal(selectedBatch, 'single')}
                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <UserPlus size={14} /> Add Student
                      </button>
                      <button
                        onClick={() => handleOpenUploadModal(selectedBatch, 'bulk')}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Upload size={14} /> Bulk Excel
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowStudentsModal(false)}
                    className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-500 transition-colors cursor-pointer"
                    aria-label="Close modal"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Search Strip */}
              {!studentsLoading && batchStudents.length > 0 && (
                <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      type="text"
                      value={modalStudentSearch}
                      onChange={(e) => setModalStudentSearch(e.target.value)}
                      placeholder="Search by student name, roll number, email, or cluster..."
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Showing {visibleStudents.length} / {batchStudents.length}
                  </span>
                </div>
              )}

              {/* Student List */}
              <div className="p-5 overflow-y-auto custom-scrollbar flex-1 bg-white dark:bg-slate-900">
                {studentsLoading ? (
                  <Loader />
                ) : batchStudents.length === 0 ? (
                  <div className="text-center text-slate-500 dark:text-slate-400 p-10 border-2 border-dashed border-slate-200 dark:border-slate-700/60 rounded-2xl bg-slate-50/70 dark:bg-slate-800/30">
                    <Users className="w-12 h-12 mx-auto mb-3 text-slate-400" />
                    <p className="font-bold text-slate-700 dark:text-slate-200">No students enrolled yet.</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {user?.role === 'admin' ? "Click 'Bulk Excel' to quickly import students into this batch." : "Contact system administrator to assign students into this batch."}
                    </p>
                  </div>
                ) : visibleStudents.length === 0 ? (
                  <div className="text-center py-10 text-slate-500 dark:text-slate-400 text-sm">
                    No students match "{modalStudentSearch}".
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleStudents.map((enr, index) => {
                      const clusterLabel = (enr.clusterId && !enr.clusterId.isDeleted ? enr.clusterId.name : null) || enr.clusterNameSnapshot || '';
                      return (
                        <div
                          key={enr._id}
                          className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 rounded-2xl hover:border-indigo-400/70 dark:hover:border-indigo-500/50 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="text-[11px] font-mono font-bold text-slate-400 w-6 text-center shrink-0">
                              {index + 1}.
                            </span>
                            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex shrink-0 items-center justify-center font-bold text-sm shadow-xs">
                              {enr.studentId?.name?.charAt(0).toUpperCase() || 'S'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-slate-900 dark:text-white text-sm truncate">
                                  {enr.studentId?.name}
                                </p>
                                {clusterLabel && (
                                  <ClusterBadge
                                    name={clusterLabel}
                                    color={enr.clusterId?.color || 'indigo'}
                                    size="xs"
                                  />
                                )}
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                Reg: <span className="text-indigo-600 dark:text-indigo-400 font-mono font-semibold">{enr.studentId?.rollNumber || 'N/A'}</span> • {enr.studentId?.email}
                              </p>
                            </div>
                          </div>
                          {user?.role === 'admin' && (
                            <button
                              onClick={() => handleRemoveStudent(enr._id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 rounded-xl transition-colors border border-rose-200 dark:border-rose-500/25 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <UserMinus size={13} /> Remove
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Interactive Student Add & Excel Bulk Upload Preview Modal */}
      {showUploadModal && selectedBatch && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                  {importMode === 'single' ? <UserPlus size={24} /> : <FileSpreadsheet size={24} />}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    {importMode === 'single' ? 'Add Single Student' : 'Bulk Student Import'} — {selectedBatch.batchName}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {importMode === 'single' 
                      ? 'Add an individual student directly into this batch database' 
                      : 'Upload Excel sheet (.xlsx / .csv) to preview and import students into database'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="px-6 pt-3 bg-slate-900/90 border-b border-slate-800 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setImportMode('single')}
                className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                  importMode === 'single'
                    ? 'border-emerald-400 text-emerald-400 bg-slate-800/80'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus size={15} /> Single Student Add
              </button>
              <button
                type="button"
                onClick={() => setImportMode('bulk')}
                className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 flex items-center gap-2 transition-all cursor-pointer ${
                  importMode === 'bulk'
                    ? 'border-emerald-400 text-emerald-400 bg-slate-800/80'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileSpreadsheet size={15} /> Bulk Excel Import
              </button>
            </div>

            {/* Content Area */}
            {importMode === 'single' ? (
              <form onSubmit={handleSingleStudentSubmit} className="p-6 overflow-y-auto space-y-5 flex-1 max-w-2xl mx-auto w-full">
                <div className="bg-slate-800/50 p-6 rounded-2xl border border-slate-700/60 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Student Full Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rahul Sharma"
                      className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
                      value={singleStudent.name}
                      onChange={e => setSingleStudent({ ...singleStudent, name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Register / Roll Number (Primary Key) <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 4MT20CS045"
                      className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-none font-mono"
                      value={singleStudent.rollNumber}
                      onChange={e => setSingleStudent({ ...singleStudent, rollNumber: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Initial Password <span className="text-slate-500 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Defaults to RegisterNumber@123 if left blank"
                      className="w-full px-4 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:border-emerald-500 outline-none font-mono"
                      value={singleStudent.password}
                      onChange={e => setSingleStudent({ ...singleStudent, password: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="px-5 py-2.5 rounded-xl font-bold text-slate-300 bg-slate-800 hover:bg-slate-700 text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={singleSaving}
                    className="px-6 py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 text-xs transition-all cursor-pointer"
                  >
                    {singleSaving ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                    {singleSaving ? 'Adding Student...' : 'Add Student to Batch'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                  {/* File Select & Template & Google Sheet Link Controls */}
                  <div className="space-y-4 bg-slate-800/60 p-4 rounded-xl border border-slate-700/50">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-slate-700/50">
                      <div className="flex items-center gap-3 w-full sm:w-auto">
                        <label className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl text-sm cursor-pointer flex items-center gap-2 shadow-md transition-all">
                          <Upload size={16} /> Choose Excel File
                          <input
                            type="file"
                            accept=".xlsx, .xls, .csv"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                        <span className="text-xs text-slate-300 truncate max-w-[200px]">
                          {uploadFileName || 'No file chosen'}
                        </span>
                      </div>

                      <button
                        onClick={handleDownloadTemplate}
                        className="px-3.5 py-2 bg-slate-800 text-slate-300 hover:text-white text-xs font-medium rounded-xl border border-slate-700 flex items-center gap-1.5 hover:bg-slate-700 transition-colors"
                      >
                        <Download size={14} className="text-emerald-400" /> Download Standard Template
                      </button>
                    </div>

                    {/* Google Sheet URL Import */}
                    <form onSubmit={handleFetchGoogleSheet} className="space-y-2">
                      <label className="block text-xs font-bold text-slate-300">
                        Or Import via Google Sheet Link
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                            <Link2 size={16} />
                          </div>
                          <input
                            type="url"
                            placeholder="Paste Google Sheet URL (e.g. https://docs.google.com/spreadsheets/d/...)"
                            value={googleSheetUrl}
                            onChange={(e) => setGoogleSheetUrl(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={fetchingSheet || !googleSheetUrl.trim()}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-md transition-all cursor-pointer"
                        >
                          {fetchingSheet ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                          {fetchingSheet ? 'Fetching...' : 'Fetch & Load Sheet'}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        💡 <strong>Pro-tip:</strong> Click <strong>File → Share → Publish to web</strong> in Google Sheets, select <strong>CSV</strong>, click Publish, and paste that link here for instant import!
                      </p>
                    </form>
                  </div>

                  {/* Parsed Preview Stats Badges */}
                  {parsedStudents.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700/50 flex items-center justify-between">
                        <div>
                          <p className="text-xs text-slate-400">Total Rows Found</p>
                          <p className="text-xl font-bold text-white mt-0.5">{parsedStudents.length}</p>
                        </div>
                        <FileSpreadsheet className="text-indigo-400" size={24} />
                      </div>
                      <div className="p-4 bg-emerald-950/30 rounded-xl border border-emerald-800/40 flex items-center justify-between">
                        <div>
                          <p className="text-xs text-emerald-400">Valid Records</p>
                          <p className="text-xl font-bold text-emerald-300 mt-0.5">{validPreviewCount + warningPreviewCount}</p>
                        </div>
                        <CheckCircle className="text-emerald-400" size={24} />
                      </div>
                      <div className="p-4 bg-rose-950/30 rounded-xl border border-rose-800/40 flex items-center justify-between">
                        <div>
                          <p className="text-xs text-rose-400">Errors / Missing Data</p>
                          <p className="text-xl font-bold text-rose-300 mt-0.5">{invalidPreviewCount}</p>
                        </div>
                        <AlertTriangle className="text-rose-400" size={24} />
                      </div>
                    </div>
                  )}

                  {/* Data Grid Preview Table */}
                  {parsedStudents.length > 0 ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-white">Live Data Preview</h3>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setPreviewFilter('all')}
                            className={`text-xs px-3 py-1 rounded-lg font-medium transition-colors ${previewFilter === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                          >
                            All ({parsedStudents.length})
                          </button>
                          <button
                            onClick={() => setPreviewFilter('valid')}
                            className={`text-xs px-3 py-1 rounded-lg font-medium transition-colors ${previewFilter === 'valid' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                          >
                            Valid ({validPreviewCount + warningPreviewCount})
                          </button>
                          {invalidPreviewCount > 0 && (
                            <button
                              onClick={() => setPreviewFilter('invalid')}
                              className={`text-xs px-3 py-1 rounded-lg font-medium transition-colors ${previewFilter === 'invalid' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                            >
                              Errors ({invalidPreviewCount})
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="border border-slate-700/60 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                        <table className="w-full text-left text-xs text-slate-300">
                          <thead className="bg-slate-800 text-slate-400 uppercase font-semibold sticky top-0 border-b border-slate-700">
                            <tr>
                              <th className="p-3">#</th>
                              <th className="p-3">Status</th>
                              <th className="p-3">Name</th>
                              <th className="p-3">Register Number (PK)</th>
                              <th className="p-3">Password</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                            {filteredPreviewStudents.map((row) => (
                              <tr key={row.rowId} className="hover:bg-slate-800/40">
                                <td className="p-3 font-mono text-slate-400">{row.rowId}</td>
                                <td className="p-3">
                                  {row.status === 'Valid' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-emerald-500/10 text-emerald-400 rounded-md border border-emerald-500/20 font-medium">
                                      <CheckCircle size={12} /> Valid
                                    </span>
                                  )}
                                  {row.status === 'Warning' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-amber-500/10 text-amber-400 rounded-md border border-amber-500/20 font-medium">
                                      <AlertTriangle size={12} /> Duplicate
                                    </span>
                                  )}
                                  {row.status === 'Invalid' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 bg-rose-500/10 text-rose-400 rounded-md border border-rose-500/20 font-medium">
                                      <AlertTriangle size={12} /> Missing Data
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 font-medium text-white">{row.name || <span className="text-rose-400 italic">Empty</span>}</td>
                                <td className="p-3 font-mono text-indigo-400">{row.rollNumber || <span className="text-rose-400 italic">Empty</span>}</td>
                                <td className="p-3 text-slate-400 font-mono">{row.password}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-12 border-2 border-dashed border-slate-800 rounded-xl bg-slate-900/40">
                      <Upload className="w-12 h-12 mx-auto text-slate-600 mb-3" />
                      <p className="text-sm font-semibold text-slate-300">Select an Excel file or paste a Google Sheet link</p>
                      <p className="text-xs text-slate-500 mt-1">Columns supported: Name, Register Number (PK), Password</p>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-5 border-t border-slate-800 bg-slate-800/80 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 transition-colors"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={parsedStudents.length === 0 || isUploading || (validPreviewCount + warningPreviewCount === 0)}
                    onClick={handleConfirmBulkUpload}
                    className="px-6 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 rounded-xl shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-all"
                  >
                    {isUploading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                    {isUploading ? 'Importing Students...' : `Confirm & Save ${validPreviewCount + warningPreviewCount} Students into Database`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Cluster Division Management Modal */}
      <ClusterManagerModal
        isOpen={Boolean(clusterModalBatch)}
        onClose={() => setClusterModalBatch(null)}
        batchId={clusterModalBatch?._id}
        batchName={clusterModalBatch?.batchName}
        onChanged={fetchBatches}
      />
    </div>
  );
};

export default BatchManagement;

