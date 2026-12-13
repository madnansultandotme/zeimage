'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Upload,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../types/domain';

export type DashboardTab = 'dashboard' | 'images' | 'folders' | 'upload' | 'settings';

interface DashboardLayoutProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onOpenDocs: () => void;
  onGoLanding: () => void;
  userProfile: UserProfile;
  driveConnected: boolean;
  onReconnectDrive: () => void;
  onSignOut: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: DashboardTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'folders', label: 'Folders', icon: FolderKanban },
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeTab,
  onSelectTab,
  onOpenDocs,
  onGoLanding,
  userProfile,
  driveConnected,
  onReconnectDrive,
  onSignOut,
  searchQuery,
  onSearchChange,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (tab: DashboardTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#FAFAFA] text-slate-900">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white lg:flex">
        <div>
          <div className="flex h-16 items-center border-b border-slate-200 px-6">
            <button
              type="button"
              onClick={onGoLanding}
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
            >
              ImageVault
            </button>
          </div>

          <nav className="space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={onOpenDocs}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>API Documentation</span>
          </button>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-medium text-slate-900 truncate">{userProfile.name}</div>
            <div className="mt-0.5 text-[11px] text-slate-500 truncate">
              {userProfile.email} · {userProfile.role}
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-64 flex-col justify-between bg-white p-4 shadow-xl">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <span className="font-display text-lg font-bold text-slate-900">ImageVault</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (activeTab !== 'images' && e.target.value.trim()) {
                    onSelectTab('images');
                  }
                }}
                placeholder="Search by filename, extension, or MIME type..."
                aria-label="Search images"
                className="w-full rounded-lg border border-slate-200 bg-[#FAFAFA] py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {driveConnected ? (
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                <CheckCircle2 className="h-4 w-4" />
                <span>Drive Connected</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={onReconnectDrive}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Connect Google Drive</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTab('upload')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </header>

        {/* Drive Session Reconnect Banner when user refreshed browser */}
        {!driveConnected && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <span>
                Google Drive session authorization is required to upload, modify, sync, or preview
                private images.
              </span>
              <button
                type="button"
                onClick={onReconnectDrive}
                className="font-semibold text-amber-950 underline underline-offset-2 hover:text-blue-800"
              >
                Authorize Google Drive Session
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
