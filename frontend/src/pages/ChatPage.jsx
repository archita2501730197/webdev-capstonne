import { useState, useEffect, useRef, useCallback } from 'react';
import { useChat } from '../context/ChatContext';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import InfoDrawer from '../components/InfoDrawer';
import CallOverlay from '../components/CallOverlay';
import QuickSwitcher from '../components/QuickSwitcher';
import {
  NewChatModal,
  GroupCreateModal,
  StarredModal,
  ProfileSettingsModal,
  ForwardModal,
  ReportModal,
} from '../components/Modals';

export default function ChatPage() {
  const { selectedChat } = useChat();
  const [showInfo, setShowInfo] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showQuickSwitcher, setShowQuickSwitcher] = useState(false);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [toast, setToast] = useState('');

  const searchInputRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
  }, []);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Keyboard-first shortcuts: Ctrl/Cmd+K, /, Esc
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSwitcher((v) => !v);
      } else if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowQuickSwitcher(false);
        setShowNewChat(false);
        setShowNewGroup(false);
        setShowStarred(false);
        setShowProfile(false);
        setForwardMsg(null);
        setReportTarget(null);
        setShowInfo(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main className={`app-shell ${showInfo && selectedChat ? 'with-drawer' : ''}`}>
      <Sidebar
        onOpenNewChat={() => setShowNewChat(true)}
        onOpenNewGroup={() => setShowNewGroup(true)}
        onOpenStarred={() => setShowStarred(true)}
        onOpenProfile={() => setShowProfile(true)}
        onOpenQuickSwitcher={() => setShowQuickSwitcher(true)}
        searchInputRef={searchInputRef}
        hiddenMobile={Boolean(selectedChat)}
      />

      <ChatWindow
        onToggleInfo={() => setShowInfo((v) => !v)}
        onForwardMessage={setForwardMsg}
        onReportMessage={(msg) => setReportTarget({ type: 'message', id: msg._id })}
        onToast={showToast}
        hiddenMobile={!selectedChat}
      />

      {showInfo && selectedChat && (
        <InfoDrawer
          onClose={() => setShowInfo(false)}
          onReportUser={(u) => setReportTarget({ type: 'user', id: u._id })}
          onToast={showToast}
        />
      )}

      <CallOverlay />

      {showNewChat && <NewChatModal onClose={() => setShowNewChat(false)} />}
      {showNewGroup && <GroupCreateModal onClose={() => setShowNewGroup(false)} />}
      {showStarred && <StarredModal onClose={() => setShowStarred(false)} />}
      {showProfile && (
        <ProfileSettingsModal
          onClose={() => setShowProfile(false)}
          onToast={showToast}
        />
      )}
      {showQuickSwitcher && (
        <QuickSwitcher onClose={() => setShowQuickSwitcher(false)} />
      )}
      {forwardMsg && (
        <ForwardModal
          message={forwardMsg}
          onClose={() => setForwardMsg(null)}
          onToast={showToast}
        />
      )}
      {reportTarget && (
        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onToast={showToast}
        />
      )}

      {toast && <div className="toast-pill">{toast}</div>}
    </main>
  );
}
