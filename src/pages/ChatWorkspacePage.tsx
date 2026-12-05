import React, { useState } from 'react';
import { CallOverlay } from '../components/calls/CallOverlay';
import { ChatWindow } from '../components/chat/ChatWindow';
import { RightInfoPanel } from '../components/chat/RightInfoPanel';
import { CreateGroupModal } from '../components/modals/CreateGroupModal';
import { ForwardModal } from '../components/modals/ForwardModal';
import { SettingsModal } from '../components/modals/SettingsModal';
import { Sidebar } from '../components/sidebar/Sidebar';
import { useChatStore } from '../store/useChatStore';

export const ChatWorkspacePage: React.FC = () => {
  const activeChatId = useChatStore((s) => s.activeChatId);
  const showRightPanel = useChatStore((s) => s.showRightPanel);
  const setActiveSidebarTab = useChatStore((s) => s.setActiveSidebarTab);

  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Sidebar (always visible on md+, toggled on mobile) */}
      <div
        className={`${
          mobileShowChat && activeChatId ? 'hidden md:flex' : 'flex'
        } w-full md:w-auto h-full`}
      >
        <Sidebar
          onOpenCreateGroup={() => setShowCreateGroup(true)}
          onOpenSettings={() => setShowSettings(true)}
          onMobileSelectChat={() => setMobileShowChat(true)}
        />
      </div>

      {/* Center Conversation */}
      <main
        className={`${
          mobileShowChat && activeChatId ? 'flex' : 'hidden md:flex'
        } flex-1 h-full min-w-0`}
      >
        <ChatWindow
          onMobileBack={() => setMobileShowChat(false)}
          onOpenDiscover={() => {
            setActiveSidebarTab('contacts');
            setMobileShowChat(false);
          }}
        />
      </main>

      {/* Right Info Panel */}
      {showRightPanel && activeChatId && (
        <div className="fixed inset-0 z-40 lg:static lg:z-auto flex justify-end bg-slate-950/40 lg:bg-transparent">
          <RightInfoPanel />
        </div>
      )}

      {/* Modals & Call Overlay */}
      {showCreateGroup && <CreateGroupModal onClose={() => setShowCreateGroup(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      <ForwardModal />
      <CallOverlay />
    </div>
  );
};
