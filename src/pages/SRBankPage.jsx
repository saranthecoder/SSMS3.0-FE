import SRBankPanel from '../components/SRBankPanel';
import { useAuth } from '../context/AuthContext';

const SRBankPage = ({ forcedMode }) => {
  const { user, refreshUser } = useAuth();
  const mode =
    forcedMode || (user?.role === 'mentor' || user?.role === 'admin' ? 'treasury' : 'student');

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6">
      <SRBankPanel mode={mode} onBalanceChanged={refreshUser} />
    </div>
  );
};

export default SRBankPage;
