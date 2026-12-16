import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { useAuth } from '../../context/AuthContext';
import Loader from '../../components/Loader';
import { 
  User as UserIcon, Mail, Phone, Lock, Save, Loader2, Camera, CalendarRange, RotateCcw
} from 'lucide-react';
import { getISTDateStr, previewWeekAndDay } from '../../utils/taskSequence';

import ImageCropModal from '../../components/ImageCropModal';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';

const AdminProfile = () => {
  const { user: authUser, updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [profileImage, setProfileImage] = useState(authUser?.equippedAvatar || authUser?.profileImage || '');
  const [cropImageSrc, setCropImageSrc] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [tomorrowDate] = useState(() => new Date(Date.now() + 24 * 60 * 60 * 1000));
  const [seqConfig, setSeqConfig] = useState(() => ({
    anchorWeek: 1,
    anchorDay: 1,
    anchorDateStr: getISTDateStr(),
    daysPerWeek: 6,
    autoAdvanceDaily: true
  }));
  const [seqDirty, setSeqDirty] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const { data } = await axios.get('/auth/profile');
        setFormData({
          name: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          password: '',
        });
        setProfileImage(data.equippedAvatar || data.profileImage || '');
        if (data.resolvedTaskSequence || data.taskSequenceConfig) {
          const resolved = data.resolvedTaskSequence;
          const rawCfg = data.taskSequenceConfig || {};
          // Display today's active Week/Day as editable values anchored to today IST once saved
          setSeqConfig({
            anchorWeek: resolved?.week ?? rawCfg.anchorWeek ?? 1,
            anchorDay: resolved?.day ?? rawCfg.anchorDay ?? 1,
            anchorDateStr: resolved?.dateStr || rawCfg.anchorDateStr || getISTDateStr(),
            daysPerWeek: rawCfg.daysPerWeek || 6,
            autoAdvanceDaily: rawCfg.autoAdvanceDaily !== false
          });
          setSeqDirty(false);
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        Swal.fire('Error', 'Failed to load profile data', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      Swal.fire('Error', 'Please upload an image file.', 'error');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setCropImageSrc(objectUrl);
    e.target.value = '';
  };

  const handleCropComplete = async (croppedFile) => {
    setCropImageSrc(null);
    setUploading(true);

    const formDataUpload = new FormData();
    formDataUpload.append('file', croppedFile);

    try {
      const uploadRes = await axios.post('/upload', formDataUpload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const fileUrl = uploadRes.data.url || uploadRes.data.fileUrl;

      // Update backend profile record
      await axios.put('/auth/profile', { profileImage: fileUrl });

      Swal.fire({
        icon: 'success',
        title: 'Profile Photo Updated!',
        text: 'Your centered 1:1 profile photo has been saved successfully.',
        timer: 2000,
        showConfirmButton: false,
        background: document.documentElement.classList.contains('dark') ? '#000000' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#000000'
      });

      setProfileImage(fileUrl);
      if (updateUser) {
        updateUser({ ...authUser, equippedAvatar: fileUrl, profileImage: fileUrl });
      }
    } catch (error) {
      console.error('Upload error:', error);
      Swal.fire('Upload Failed', error.response?.data?.message || 'Failed to upload cropped image.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    
    const todayIST = getISTDateStr();
    const updateData = {
      ...formData,
      taskSequenceConfig: {
        anchorWeek: Math.max(1, Number(seqConfig.anchorWeek) || 1),
        anchorDay: Math.max(1, Math.min(Number(seqConfig.daysPerWeek) || 6, Number(seqConfig.anchorDay) || 1)),
        anchorDateStr: seqDirty ? todayIST : (seqConfig.anchorDateStr || todayIST),
        daysPerWeek: Number(seqConfig.daysPerWeek) || 6,
        autoAdvanceDaily: Boolean(seqConfig.autoAdvanceDaily)
      }
    };
    if (!updateData.password) {
      delete updateData.password;
    }

    try {
      const { data } = await axios.put('/auth/profile', updateData);
      if (data?.resolvedTaskSequence || data?.taskSequenceConfig) {
        setSeqConfig({
          anchorWeek: data.resolvedTaskSequence?.week ?? updateData.taskSequenceConfig.anchorWeek,
          anchorDay: data.resolvedTaskSequence?.day ?? updateData.taskSequenceConfig.anchorDay,
          anchorDateStr: data.resolvedTaskSequence?.dateStr ?? todayIST,
          daysPerWeek: data.taskSequenceConfig?.daysPerWeek ?? updateData.taskSequenceConfig.daysPerWeek,
          autoAdvanceDaily: data.taskSequenceConfig?.autoAdvanceDaily !== false
        });
        setSeqDirty(false);
      }
      if (updateUser && authUser) {
        updateUser({
          ...authUser,
          name: data.name || authUser.name,
          taskSequenceConfig: data.taskSequenceConfig,
          resolvedTaskSequence: data.resolvedTaskSequence
        });
      }
      Swal.fire({
        icon: 'success',
        title: 'Profile Updated',
        text: 'Your profile & task Week/Day sequence settings have been updated.',
        background: document.documentElement.classList.contains('dark') ? '#000000' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#000000',
        confirmButtonColor: '#0ea5e9'
      });
      setFormData({ ...formData, password: '' });
    } catch (error) {
      console.error('Error updating profile:', error);
      Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: error.response?.data?.message || 'Something went wrong',
        background: document.documentElement.classList.contains('dark') ? '#000000' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#000000',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Loader />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center gap-6">
        <div className="relative group/avatar shrink-0">
          <div className="w-20 h-20 rounded-full bg-primary-100 dark:bg-primary-900/50 text-primary-600 dark:text-primary-400 flex items-center justify-center border-4 border-white dark:border-white/10 shadow-lg overflow-hidden relative">
            {(() => {
              const resolvedPhoto = resolveMediaUrl(profileImage, { fallback: '' });
              return resolvedPhoto ? (
                <img
                  key={resolvedPhoto}
                  src={resolvedPhoto}
                  alt="Admin Avatar"
                  className="w-full h-full object-cover object-top"
                  onError={(e) => handleMediaImgError(e, profileImage, '/logo.png')}
                />
              ) : (
                <UserIcon size={36} />
              );
            })()}
            {uploading && (
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                <Loader2 className="animate-spin text-white" size={20} />
              </div>
            )}
          </div>
          <label className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-sky-500 hover:bg-sky-600 text-white flex items-center justify-center shadow-md cursor-pointer transition-colors border-2 border-white dark:border-slate-900">
            <Camera size={14} />
            <input type="file" accept="image/*" className="hidden" onChange={handleFileSelect} disabled={uploading} />
          </label>
        </div>
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            {authUser?.role === 'mentor' ? 'Mentor Profile' : 'Admin Profile'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            Manage your account, academic Week/Day task numbering setup, and security settings
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel p-6 md:p-8 space-y-6">
        
        {/* Basic Info Section */}
        <div>
          <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100 mb-4 border-b border-slate-200 dark:border-white/10 pb-2">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="text" 
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className="input-field pl-10"
                  required
                />
              </div>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Email Address (Read Only)</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="email" 
                  value={formData.email}
                  className="input-field pl-10 opacity-70 cursor-not-allowed bg-slate-100 dark:bg-white/5"
                  disabled
                />
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Phone Number</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="tel" 
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+1 (234) 567-8900"
                  className="input-field pl-10"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Academic Week & Day Sequence Setup */}
        <div className="pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-200 dark:border-white/10 pb-2 mt-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <CalendarRange className="text-indigo-500" size={20} />
                Task Sequence Setup (Week &amp; Day)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Controls automatic sequential task titles like <code className="font-mono font-bold text-indigo-600 dark:text-indigo-400">W{seqConfig.anchorWeek}D{seqConfig.anchorDay}T1</code> (common) and <code className="font-mono font-bold text-emerald-600 dark:text-emerald-400">W{seqConfig.anchorWeek}D{seqConfig.anchorDay}T1C_A</code> (cluster).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSeqConfig(prev => ({
                  ...prev,
                  anchorWeek: 1,
                  anchorDay: 1,
                  anchorDateStr: getISTDateStr()
                }));
                setSeqDirty(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} /> Reset to W1D1
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Current Week</label>
              <input
                type="number"
                min="1"
                value={seqConfig.anchorWeek}
                onChange={(e) => {
                  setSeqConfig({ ...seqConfig, anchorWeek: Math.max(1, Number(e.target.value) || 1), anchorDateStr: getISTDateStr() });
                  setSeqDirty(true);
                }}
                className="input-field font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Current Day</label>
              <input
                type="number"
                min="1"
                max={seqConfig.daysPerWeek || 6}
                value={seqConfig.anchorDay}
                onChange={(e) => {
                  const maxD = Number(seqConfig.daysPerWeek) || 6;
                  setSeqConfig({
                    ...seqConfig,
                    anchorDay: Math.max(1, Math.min(maxD, Number(e.target.value) || 1)),
                    anchorDateStr: getISTDateStr()
                  });
                  setSeqDirty(true);
                }}
                className="input-field font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Training Days / Week</label>
              <select
                value={seqConfig.daysPerWeek}
                onChange={(e) => {
                  const nextDpw = Number(e.target.value) || 6;
                  setSeqConfig(prev => ({
                    ...prev,
                    daysPerWeek: nextDpw,
                    anchorDay: Math.min(nextDpw, prev.anchorDay || 1),
                    anchorDateStr: getISTDateStr()
                  }));
                  setSeqDirty(true);
                }}
                className="input-field font-semibold cursor-pointer"
              >
                <option value={6}>6 Days/Week (Mon–Sat, Skips Sunday)</option>
                <option value={5}>5 Days/Week (Mon–Fri, Skips Weekends)</option>
                <option value={7}>7 Days/Week (Every Day)</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={seqConfig.autoAdvanceDaily}
                onChange={(e) => {
                  setSeqConfig({ ...seqConfig, autoAdvanceDaily: e.target.checked, anchorDateStr: getISTDateStr() });
                  setSeqDirty(true);
                }}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4 cursor-pointer"
              />
              <div>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100 block">
                  Auto-Update Week &amp; Day Every Day
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {seqConfig.autoAdvanceDaily
                    ? 'Enabled: Day advances automatically each training day and rolls over to next Week cleanly.'
                    : 'Disabled: Week & Day stay pinned until you update them manually here.'}
                </span>
              </div>
            </label>

            <div className="text-xs shrink-0 space-y-1 bg-white dark:bg-slate-900/80 px-3.5 py-2.5 rounded-xl border border-indigo-200/60 dark:border-indigo-700/50">
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Today&apos;s Prefix:</span>
                <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">
                  W{seqConfig.anchorWeek}D{seqConfig.anchorDay}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Next Training Day:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {previewWeekAndDay({
                    ...seqConfig,
                    anchorDateStr: seqDirty ? getISTDateStr() : seqConfig.anchorDateStr
                  }, tomorrowDate).prefix}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 pt-0.5 border-t border-slate-100 dark:border-slate-800">
                Common: <b>W{seqConfig.anchorWeek}D{seqConfig.anchorDay}T1</b> • Cluster A: <b>W{seqConfig.anchorWeek}D{seqConfig.anchorDay}T1C_A</b>
              </div>
            </div>
          </div>
        </div>

        {/* Security Section */}
        <div>
          <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100 mb-4 border-b border-slate-200 dark:border-white/10 pb-2 mt-8">Security settings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Change Password (Leave blank to keep current)</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="password" 
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter new password"
                  className="input-field pl-10"
                  minLength="6"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 flex justify-end">
          <button 
            type="submit" 
            disabled={saving}
            className="btn-primary flex items-center gap-2 min-w-[140px] justify-center"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>

      </form>

      {cropImageSrc && (
        <ImageCropModal 
          imageSrc={cropImageSrc} 
          onClose={() => setCropImageSrc(null)} 
          onCropComplete={handleCropComplete} 
        />
      )}
    </div>
  );
};

export default AdminProfile;
