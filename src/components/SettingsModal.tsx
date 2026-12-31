import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  AppData,
  Category,
  MainTabType,
  AppTheme,
  ViewSettings,
  ArchiveItem,
  TagFieldKey,
  MEDIA_TAG_FIELDS,
  GAME_TAG_FIELDS,
  BOOK_TAG_FIELDS,
  UiExperimentsState,
  FabPositions,
  FabPositionProfile,
  DEFAULT_FAB_POSITIONS,
  DEFAULT_FAB_PROFILES,
  areFabPositionsEqual,
  normalizeFabPositions,
  CustomBadge,
  BADGE_GLOW_COLORS,
  getBadgeColorOption,
  BadgeColorOption,
} from '../types';
import { optimizeBadgeIcon } from '../utils/imageOptimizer';
import { createDefaultTierRows, INITIAL_DATA } from '../data/initialData';
import {
  downloadJsonFile,
  parseUploadedJson,
  downloadPhoneHtml,
  exportAppDataToZip,
  importAppDataFromZip,
  previewZipBackupItemCount,
  cleanOrphanImagesInFolder,
  generateFullBackupInFolder,
  listFolderBackups,
  restoreFromFolderBackup,
  FolderBackupItem,
  getFormattedDateForFilename,
  exportTierListBackup,
  parseTierListBackupFile,
  checkDirectoryHandleAccessibility,
  safeLocalStorageSet,
  deleteBadgeImageFromFolder,
  deleteCachedImageBlob,
  nextBadgeFileName,
} from '../utils/fileSystem';
import {
  getFieldScopedTags,
  getFieldScopedTagCounts,
  renameTagInItems,
  removeTagFromItems,
} from '../utils/tagUtils';
import { CustomDialog, DialogOptions } from './CustomDialog';
import { BadgeSpotlightModal } from './BadgeSpotlightModal';
import { initAnkiCard } from '../utils/ankiUtils';
import { BUILD_TIME, hasLogFolder, exportErrorLog } from '../utils/errorLog';
import {
  X,
  Plus,
  Trash2,
  FolderSync,
  Download,
  Upload,
  Smartphone,
  CheckCircle,
  AlertCircle,
  HardDrive,
  Layers,
  Settings,
  Palette,
  Keyboard,
  Check,
  Shield,
  RotateCcw,
  Tag,
  Tags,
  Edit2,
  Film,
  Gamepad2,
  BookOpen,
  Building2,
  Clapperboard,
  Users,
  FileArchive,
  Sparkles,
  Search,
  ShieldCheck,
  FolderArchive,
  FolderOpen,
  History,
  Calendar,
  Clock,
  FolderTree,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Wrench,
  Bookmark,
  BarChart3,
  Pencil,
  GitBranch,
  KeyRound,
  ExternalLink,
  HelpCircle,
  Eye,
  EyeOff,
  Type,
  Award,
  Copy,
  ClipboardPaste,
  Info,
  Image as ImageIcon,
} from 'lucide-react';
import {
  GitHubSyncConfig,
  parseOwnerAndRepo,
  testGitHubConnection,
  saveGitHubSyncConfig,
  clearMemoryDataUrlCache,
} from '../utils/githubSync';
import {
  getGeminiApiKey,
  setGeminiApiKey,
  testGeminiApiKey,
} from '../utils/geminiAi';
import {
  getTmdbApiKey,
  setTmdbApiKey,
  getAssistantImagesEnabled,
  setAssistantImagesEnabled,
  testTmdbConnection,
  isTmdbReadAccessToken,
} from '../utils/tmdbApi';
import { logError } from '../utils/errorLog';

interface SettingsModalProps {
  appData: AppData;
  activeMainTab: MainTabType;
  dirHandle: FileSystemDirectoryHandle | null;
  viewSettings: ViewSettings;
  searchQuery?: string;
  onSearchTag?: (tag: string, mainTab?: MainTabType) => void;
  onUpdateViewSettings: (newSettings: Partial<ViewSettings>) => void;
  onStartFabPositionEdit?: () => void;
  uiExperiments?: UiExperimentsState;
  onUpdateUiExperiments?: (updater: (prev: UiExperimentsState) => UiExperimentsState) => void;
  onConnectFolder: () => Promise<void>;
  onDisconnectFolder: () => void;
  onUpdateCategories: (mainTab: MainTabType, newCategories: Category[]) => void;
  onUpdateItems?: (newItems: ArchiveItem[]) => void;
  onSelectItem?: (item: ArchiveItem, highlightedTag?: string) => void;
  onPreviewItem?: (item: ArchiveItem) => void;
  onReplaceAllData: (newData: AppData) => void;
  onClose: () => void;
  initialTab?: 'categories' | 'tags' | 'themes' | 'shortcuts' | 'storage';
  highlightConnectFolder?: boolean;
  githubConfig?: GitHubSyncConfig;
  onSaveGitHubConfig?: (config: GitHubSyncConfig) => void;
  onTriggerPcSync?: () => Promise<void>;
  onTriggerMobileSync?: () => Promise<void>;
  onUpdateCustomBadges?: (newBadges: CustomBadge[]) => void;
  onBadgeClick?: (badge: CustomBadge) => void;
}

interface ThemeOption {
  id: AppTheme;
  name: string;
  desc: string;
  bgPreview: string;
  accentPreview: string;
  cardPreview: string;
  borderPreview: string;
}

const THEMES: ThemeOption[] = [
  {
    id: 'pure-dark',
    name: 'Saf Siyah (OLED)',
    desc: 'Maksimum kontrast, zifiri siyah zemin (#000000) ve sade metalik çizgiler',
    bgPreview: 'bg-[#000000]',
    cardPreview: 'bg-[#0c0c0e]',
    accentPreview: 'bg-white',
    borderPreview: 'border-white/20',
  },
  {
    id: 'charcoal-gray',
    name: 'Koyu Gri (Dark Slate / Charcoal)',
    desc: 'Çok koyu, şık ve mat antrasit/gri zemin (#0f1115)',
    bgPreview: 'bg-[#0f1115]',
    cardPreview: 'bg-[#181b22]',
    accentPreview: 'bg-slate-300',
    borderPreview: 'border-slate-500/30',
  },
  {
    id: 'nordic-frost',
    name: 'Kuzey Işıkları (Nordic Frost)',
    desc: 'Soğuk antrasit zemin üzerinde ferah buzul mavisi detaylar (#0b131e)',
    bgPreview: 'bg-[#0b131e]',
    cardPreview: 'bg-[#142030]',
    accentPreview: 'bg-sky-400',
    borderPreview: 'border-sky-500/30',
  },
  {
    id: 'crimson-night',
    name: 'Kızıl Gece (Crimson Noir)',
    desc: 'Derin kadife siyah zemin üzerinde zarif yakut ve kızıl ambiyans (#12080a)',
    bgPreview: 'bg-[#12080a]',
    cardPreview: 'bg-[#1f0f13]',
    accentPreview: 'bg-rose-500',
    borderPreview: 'border-rose-500/30',
  },
  {
    id: 'emerald-abyss',
    name: 'Zümrüt Derinliği (Emerald Abyss)',
    desc: 'Büyüleyici derin çam yeşili zemin üzerinde parlak zümrüt detaylar (#071510)',
    bgPreview: 'bg-[#071510]',
    cardPreview: 'bg-[#102920]',
    accentPreview: 'bg-emerald-400',
    borderPreview: 'border-emerald-500/30',
  },
  {
    id: 'amethyst-twilight',
    name: 'Ametist Alacakaranlık (Amethyst Twilight)',
    desc: 'Koyu gece moru zemin üzerinde ışıltılı leylak ve lavanta tonları (#100a1c)',
    bgPreview: 'bg-[#100a1c]',
    cardPreview: 'bg-[#211638]',
    accentPreview: 'bg-purple-400',
    borderPreview: 'border-purple-500/30',
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  appData,
  activeMainTab,
  dirHandle,
  viewSettings,
  searchQuery = '',
  onSearchTag,
  onUpdateViewSettings,
  onStartFabPositionEdit,
  uiExperiments = {
    toolbarStyle: 'default',
    cardGlow: false,
    cardVignette: 'none',
    cardRadius: 'normal',
    cardHoverMotion: 'none',
    bgAtmosphere: 'default',
    badgeStyle: 'default',
    badgeDensity: 'full',
  },
  onUpdateUiExperiments,
  onConnectFolder,
  onDisconnectFolder,
  onUpdateCategories,
  onUpdateItems,
  onSelectItem,
  onPreviewItem,
  onReplaceAllData,
  onClose,
  initialTab,
  highlightConnectFolder,
  githubConfig,
  onSaveGitHubConfig,
  onTriggerPcSync,
  onTriggerMobileSync,
  onUpdateCustomBadges,
  onBadgeClick,
}) => {
  const [spotlightBadge, setSpotlightBadge] = useState<CustomBadge | null>(null);

  const handleBadgeClick = (badge: CustomBadge) => {
    if (onBadgeClick) {
      onBadgeClick(badge);
    } else {
      setSpotlightBadge(badge);
    }
  };

  const [activeTab, setActiveTab] = useState<'categories' | 'tags' | 'themes' | 'shortcuts' | 'storage'>(() => {
    if (initialTab) {
      if (initialTab === 'shortcuts' && typeof window !== 'undefined' && window.innerWidth < 640) {
        return 'themes';
      }
      return initialTab;
    }
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      return 'tags';
    }
    return 'categories';
  });

  useEffect(() => {
    if (initialTab) {
      if (initialTab === 'shortcuts' && typeof window !== 'undefined' && window.innerWidth < 640) {
        setActiveTab('themes');
      } else {
        setActiveTab(initialTab);
      }
    }
  }, [initialTab]);

  // Easter Egg / Secret Protocol Info State (4+ clicks then 4s press-and-hold)
  const [secretClicks, setSecretClicks] = useState<number>(0);
  const [showSecretModal, setShowSecretModal] = useState<boolean>(false);
  const secretPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const secretClickResetTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (secretPressTimerRef.current) clearTimeout(secretPressTimerRef.current);
      if (secretClickResetTimerRef.current) clearTimeout(secretClickResetTimerRef.current);
    };
  }, []);

  const handleSecretClick = () => {
    setSecretClicks((prev) => {
      const next = prev + 1;
      if (secretClickResetTimerRef.current) clearTimeout(secretClickResetTimerRef.current);
      secretClickResetTimerRef.current = setTimeout(() => {
        setSecretClicks(0);
      }, 5000);
      return next;
    });
  };

  const handleSecretPressStart = () => {
    if (secretClicks > 3) {
      if (secretPressTimerRef.current) clearTimeout(secretPressTimerRef.current);
      secretPressTimerRef.current = setTimeout(() => {
        setShowSecretModal(true);
        setSecretClicks(0);
      }, 3000);
    }
  };

  const handleSecretPressEnd = () => {
    if (secretPressTimerRef.current) {
      clearTimeout(secretPressTimerRef.current);
      secretPressTimerRef.current = null;
    }
  };

  const [settingsMainTab, setSettingsMainTab] = useState<MainTabType>(activeMainTab);
  const [tagFieldKey, setTagFieldKey] = useState<TagFieldKey>('firm');
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [activeTagPopover, setActiveTagPopover] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [importingZip, setImportingZip] = useState(false);
  const [cleaningImages, setCleaningImages] = useState(false);
  const [takingFullBackup, setTakingFullBackup] = useState(false);
  const [showAdvancedStorage, setShowAdvancedStorage] = useState(false);
  const [isBackupsModalOpen, setIsBackupsModalOpen] = useState(false);
  const [folderBackups, setFolderBackups] = useState<FolderBackupItem[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [newFabProfileName, setNewFabProfileName] = useState('');
  const [fabProfileSuccessMsg, setFabProfileSuccessMsg] = useState<string | null>(null);
  const [fabProfileErrorMsg, setFabProfileErrorMsg] = useState<string | null>(null);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editingProfileName, setEditingProfileName] = useState('');

  // Active Tier List subgroups config popover state
  const [activeTierSubgroupCatId, setActiveTierSubgroupCatId] = useState<string | null>(null);
  const tierSubgroupPopoverRef = useRef<HTMLDivElement>(null);

  // Close tier subgroup popover on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        activeTierSubgroupCatId &&
        tierSubgroupPopoverRef.current &&
        !tierSubgroupPopoverRef.current.contains(e.target as Node)
      ) {
        setActiveTierSubgroupCatId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [activeTierSubgroupCatId]);

  // --- Özel Rozet & Nişan Yönetimi State ---
  const [isBadgeAccordionOpen, setIsBadgeAccordionOpen] = useState(false);
  const [editingBadgeId, setEditingBadgeId] = useState<string | null>(null);
  const [badgeName, setBadgeName] = useState('');
  const [badgeTargetTab, setBadgeTargetTab] = useState<'media' | 'game' | 'book'>('media');
  const [badgeIconData, setBadgeIconData] = useState('');
  const [badgeColor, setBadgeColor] = useState('gold');
  const [badgeScale, setBadgeScale] = useState<number>(1.0);
  const [badgeFormError, setBadgeFormError] = useState<string | null>(null);
  const [copiedPromptFeedback, setCopiedPromptFeedback] = useState(false);
  const [showAiPromptTooltip, setShowAiPromptTooltip] = useState(false);
  const [badgeFilterTab, setBadgeFilterTab] = useState<'all' | 'media' | 'game' | 'book'>('all');
  const [activeBadgePopover, setActiveBadgePopover] = useState<string | null>(null);
  const badgeFileInputRef = useRef<HTMLInputElement>(null);
  const badgePopoverRef = useRef<HTMLDivElement>(null);
  const aiTipRef = useRef<HTMLDivElement>(null);
  const badgeFormRef = useRef<HTMLDivElement>(null);

  const scrollToBadgeForm = () => {
    setTimeout(() => {
      badgeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  // Close badge popover on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        activeBadgePopover &&
        badgePopoverRef.current &&
        !badgePopoverRef.current.contains(e.target as Node)
      ) {
        setActiveBadgePopover(null);
      }
      if (
        showAiPromptTooltip &&
        aiTipRef.current &&
        !aiTipRef.current.contains(e.target as Node)
      ) {
        setShowAiPromptTooltip(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [activeBadgePopover, showAiPromptTooltip]);

  const resetBadgeForm = () => {
    setIsBadgeAccordionOpen(false);
    setEditingBadgeId(null);
    setBadgeName('');
    setBadgeTargetTab('media');
    setBadgeIconData('');
    setBadgeColor('gold');
    setBadgeScale(1.0);
    setBadgeFormError(null);
  };

  const handleOpenNewBadgeForm = () => {
    setEditingBadgeId(null);
    setBadgeName('');
    setBadgeTargetTab('media');
    setBadgeIconData('');
    setBadgeColor('gold');
    setBadgeScale(1.0);
    setBadgeFormError(null);
    setIsBadgeAccordionOpen(true);
    scrollToBadgeForm();
  };

  const handleEditBadge = (badge: CustomBadge) => {
    setEditingBadgeId(badge.id);
    setBadgeName(badge.name);
    setBadgeTargetTab(badge.targetTab);
    setBadgeIconData(badge.iconData);
    setBadgeColor(badge.color);
    setBadgeScale(badge.scale ?? 1.0);
    setBadgeFormError(null);
    setIsBadgeAccordionOpen(true);
    scrollToBadgeForm();
  };

  const handleCopyAiPrompt = async () => {
    try {
      await navigator.clipboard.writeText('1:1 square, isolated on transparent background, no text');
      setCopiedPromptFeedback(true);
      setTimeout(() => setCopiedPromptFeedback(false), 2000);
    } catch {
      // Ignore copy error
    }
  };

  const handleBadgeFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const optimized = await optimizeBadgeIcon(file, 512);
        setBadgeIconData(optimized);
        setBadgeFormError(null);
      } catch (err: any) {
        logError('SettingsModal.handleBadgeFileSelect', err);
        setBadgeFormError(err.message || 'Görsel yüklenemedi.');
      }
    }
    if (e.target) e.target.value = '';
  };

  const handleBadgePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((t) => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            const optimized = await optimizeBadgeIcon(blob, 512);
            setBadgeIconData(optimized);
            setBadgeFormError(null);
            return;
          }
        }
      }
      setBadgeFormError('Panoda görsel bulunamadı. Lütfen görseli kopyalayıp Ctrl+V tuşlarına basın.');
      setTimeout(() => setBadgeFormError(null), 3500);
    } catch {
      setBadgeFormError('Panodan yapıştırmak için doğrudan Ctrl+V tuşlarına basabilirsiniz.');
      setTimeout(() => setBadgeFormError(null), 3500);
    }
  };

  const handleBadgePasteEvent = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          e.preventDefault();
          try {
            const optimized = await optimizeBadgeIcon(blob, 512);
            setBadgeIconData(optimized);
            setBadgeFormError(null);
          } catch (err: any) {
            logError('SettingsModal.handleBadgePasteEvent', err);
            setBadgeFormError(err.message || 'Görsel işlenemedi.');
          }
          return;
        }
      }
    }
  };

  const handleSaveBadgeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = badgeName.trim();
    if (!trimmed) {
      setBadgeFormError('Lütfen bir rozet adı girin.');
      return;
    }
    if (!badgeIconData) {
      setBadgeFormError('Lütfen bir rozet ikonu yükleyin veya panodan yapıştırın.');
      return;
    }

    const currentBadges = appData.customBadges || [];

    if (editingBadgeId) {
      const updated = currentBadges.map((b) =>
        b.id === editingBadgeId
          ? {
              ...b,
              name: trimmed,
              iconData: badgeIconData,
              // Changed icon gets a new file name, so GitHub and the phone pick up the new image
              fileName: nextBadgeFileName(b.id, b.iconData, badgeIconData, b.fileName),
              color: badgeColor,
              targetTab: badgeTargetTab,
              scale: badgeScale > 1 ? Number(badgeScale.toFixed(2)) : undefined,
              updatedAt: Date.now(),
            }
          : b
      );
      if (onUpdateCustomBadges) {
        onUpdateCustomBadges(updated);
      } else {
        onReplaceAllData({
          ...appData,
          customBadges: updated,
          lastUpdated: new Date().toISOString(),
        });
      }
      safeLocalStorageSet('lore_custom_badges', JSON.stringify(updated));
    } else {
      const newBadge: CustomBadge = {
        id: `badge_${Date.now()}`,
        name: trimmed,
        iconData: badgeIconData,
        color: badgeColor,
        targetTab: badgeTargetTab,
        scale: badgeScale > 1 ? Number(badgeScale.toFixed(2)) : undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const updated = [...currentBadges, newBadge];
      if (onUpdateCustomBadges) {
        onUpdateCustomBadges(updated);
      } else {
        onReplaceAllData({
          ...appData,
          customBadges: updated,
          lastUpdated: new Date().toISOString(),
        });
      }
      safeLocalStorageSet('lore_custom_badges', JSON.stringify(updated));
    }

    resetBadgeForm();
  };

  const handleDeleteBadgeClick = (badge: CustomBadge) => {
    setDialogOptions({
      type: 'confirm',
      title: 'Rozeti Sil',
      message: `"${badge.name}" rozetini silmek istediğinize emin misiniz? Bu işlem rozeti kütüphanedeki tüm yapımlardan otomatik olarak kaldıracaktır (kaskad temizlik).`,
      confirmText: 'Sil',
      onConfirm: () => {
        // Option B: Automatically delete the badge image from disk folder and memory cache immediately
        if (dirHandle) {
          deleteBadgeImageFromFolder(dirHandle, badge.id, badge.fileName).catch((err) => {
            console.warn('Failed to delete badge image from folder:', err);
            logError('SettingsModal.handleDeleteBadgeClick', err);
          });
        }
        if (badge.fileName) {
          deleteCachedImageBlob(badge.fileName).catch(() => {});
          clearMemoryDataUrlCache(badge.fileName);
        }
        deleteCachedImageBlob(`badge_${badge.id}.webp`).catch(() => {});
        deleteCachedImageBlob(`badge_${badge.id}.png`).catch(() => {});
        clearMemoryDataUrlCache(`badge_${badge.id}.webp`);
        clearMemoryDataUrlCache(`badge_${badge.id}.png`);

        const currentBadges = appData.customBadges || [];
        const updatedBadges = currentBadges.filter((b) => b.id !== badge.id);
        const updatedItems = appData.items.map((it) => {
          if (it.badges && it.badges.includes(badge.id)) {
            return {
              ...it,
              badges: it.badges.filter((id) => id !== badge.id),
            };
          }
          return it;
        });

        onReplaceAllData({
          ...appData,
          customBadges: updatedBadges,
          items: updatedItems,
          lastUpdated: new Date().toISOString(),
        });
        if (onUpdateCustomBadges) {
          onUpdateCustomBadges(updatedBadges);
        }
        if (onUpdateItems) {
          onUpdateItems(updatedItems);
        }
        safeLocalStorageSet('lore_custom_badges', JSON.stringify(updatedBadges));
        if (editingBadgeId === badge.id) {
          resetBadgeForm();
        }
      },
    });
  };

  const customBadges = appData.customBadges || [];
  const filteredBadges = useMemo(() => {
    if (badgeFilterTab === 'all') {
      const tabOrder: Record<string, number> = { media: 1, game: 2, book: 3 };
      return [...customBadges].sort((a, b) => {
        const orderA = a.targetTab ? (tabOrder[a.targetTab] ?? 99) : 99;
        const orderB = b.targetTab ? (tabOrder[b.targetTab] ?? 99) : 99;
        return orderA - orderB;
      });
    }
    return customBadges.filter((b) => b.targetTab === badgeFilterTab);
  }, [customBadges, badgeFilterTab]);

  const badgeCounts = useMemo(() => {
    const mediaCount = customBadges.filter((b) => b.targetTab === 'media').length;
    const gameCount = customBadges.filter((b) => b.targetTab === 'game').length;
    const bookCount = customBadges.filter((b) => b.targetTab === 'book').length;
    return {
      all: customBadges.length,
      media: mediaCount,
      game: gameCount,
      book: bookCount,
    };
  }, [customBadges]);

  const badgeUsageMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of appData.items) {
      if (it.badges && Array.isArray(it.badges)) {
        for (const bId of it.badges) {
          map.set(bId, (map.get(bId) || 0) + 1);
        }
      }
    }
    return map;
  }, [appData.items]);

  // Custom in-app dialog state
  const [dialogOptions, setDialogOptions] = useState<DialogOptions | null>(null);

  // GitHub Sync State
  const [ghOwner, setGhOwner] = useState(githubConfig?.owner || '');
  const [ghRepo, setGhRepo] = useState(githubConfig?.repo || '');
  const [ghBranch, setGhBranch] = useState(githubConfig?.branch || 'main');
  const [ghFilePath, setGhFilePath] = useState(githubConfig?.filePath || 'yapim-arsivim-data.json');
  const [ghToken, setGhToken] = useState(githubConfig?.token || '');
  const [showGhToken, setShowGhToken] = useState(false);
  const [testingGh, setTestingGh] = useState(false);
  const [ghTestResult, setGhTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [ghActionLoading, setGhActionLoading] = useState(false);
  const [showGhHelp, setShowGhHelp] = useState(false);

  // Gemini AI State
  const [geminiKey, setGeminiKey] = useState<string>(() => getGeminiApiKey());
  const [showGeminiKey, setShowGeminiKey] = useState<boolean>(false);
  const [testingGemini, setTestingGemini] = useState<boolean>(false);
  const [geminiTestResult, setGeminiTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showGeminiHelp, setShowGeminiHelp] = useState<boolean>(false);

  const handleSaveGeminiKey = () => {
    const trimmed = geminiKey.trim();
    setGeminiApiKey(trimmed);
    setGeminiTestResult(null);
    setDialogOptions({
      type: 'alert',
      variant: 'success',
      title: 'Gemini API Anahtarı Kaydedildi',
      message: trimmed
        ? 'Gemini API anahtarınız bu tarayıcıya güvenle kaydedildi. Yapım eklerken ve düzenlerken AI özelliklerini kullanabilirsiniz.'
        : 'Gemini API anahtarı temizlendi.',
    });
  };

  const handleTestGeminiConnection = async () => {
    const trimmed = geminiKey.trim();
    if (!trimmed) {
      setGeminiTestResult({
        success: false,
        message: 'Lütfen test etmeden önce bir API anahtarı girin.',
      });
      return;
    }
    setTestingGemini(true);
    setGeminiTestResult(null);
    try {
      const res = await testGeminiApiKey(trimmed);
      setGeminiTestResult(res);
    } catch (err: unknown) {
      logError('SettingsModal.handleTestGeminiConnection', err);
      const msg = err instanceof Error ? err.message : String(err);
      setGeminiTestResult({
        success: false,
        message: `Bağlantı hatası: ${msg.slice(0, 100)}`,
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleClearGeminiKey = () => {
    setGeminiKey('');
    setGeminiApiKey('');
    setGeminiTestResult(null);
    setDialogOptions({
      type: 'alert',
      title: 'Gemini API Anahtarı Silindi',
      message: 'API anahtarı tarayıcı hafızasından kaldırıldı.',
    });
  };

  // TMDB & Görsel Sağlayıcıları State (Resimler.md Şartnamesi - 1. Aşama)
  const [tmdbKey, setTmdbKey] = useState<string>(() => getTmdbApiKey());
  const [showTmdbKey, setShowTmdbKey] = useState<boolean>(false);
  const [testingTmdb, setTestingTmdb] = useState<boolean>(false);
  const [tmdbTestResult, setTmdbTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showTmdbHelp, setShowTmdbHelp] = useState<boolean>(false);
  const [assistantImagesEnabled, setLocalAssistantImagesEnabled] = useState<boolean>(() => getAssistantImagesEnabled());

  const handleToggleAssistantImages = (enabled: boolean) => {
    setLocalAssistantImagesEnabled(enabled);
    setAssistantImagesEnabled(enabled);
  };

  const handleSaveTmdbKey = () => {
    const trimmed = tmdbKey.trim();
    setTmdbApiKey(trimmed);
    setTmdbTestResult(null);
    setDialogOptions({
      type: 'alert',
      variant: 'success',
      title: 'TMDB API Anahtarı Kaydedildi',
      message: trimmed
        ? 'TMDB bağlantı bilgisi bu tarayıcıya güvenle kaydedildi. Asistan önerilerinde dikey afişler ve sahne galerileri aktif olacaktır.'
        : 'TMDB API anahtarı temizlendi.',
    });
  };

  const handleTestTmdbConnection = async () => {
    const trimmed = tmdbKey.trim();
    if (!trimmed) {
      setTmdbTestResult({
        success: false,
        message: 'Lütfen test etmeden önce bir TMDB API anahtarı veya jetonu girin.',
      });
      return;
    }
    setTestingTmdb(true);
    setTmdbTestResult(null);
    try {
      const res = await testTmdbConnection(trimmed);
      setTmdbTestResult(res);
    } catch (err: unknown) {
      logError('SettingsModal.handleTestTmdbConnection', err);
      const msg = err instanceof Error ? err.message : String(err);
      setTmdbTestResult({
        success: false,
        message: `Bağlantı hatası: ${msg.slice(0, 100)}`,
      });
    } finally {
      setTestingTmdb(false);
    }
  };

  const handleClearTmdbKey = () => {
    setTmdbKey('');
    setTmdbApiKey('');
    setTmdbTestResult(null);
    setDialogOptions({
      type: 'alert',
      title: 'TMDB API Anahtarı Silindi',
      message: 'TMDB anahtarı tarayıcı hafızasından kaldırıldı.',
    });
  };

  useEffect(() => {
    if (githubConfig) {
      setGhOwner(githubConfig.owner || '');
      setGhRepo(githubConfig.repo || '');
      setGhBranch(githubConfig.branch || 'main');
      setGhFilePath(githubConfig.filePath || 'yapim-arsivim-data.json');
      setGhToken(githubConfig.token || '');
    }
  }, [githubConfig]);

  const handleSaveGhConfig = () => {
    const rawRepo = ghRepo.trim();
    const rawOwner = ghOwner.trim();
    const parsed = parseOwnerAndRepo(rawRepo.includes('/') ? rawRepo : (rawOwner ? `${rawOwner}/${rawRepo}` : rawRepo));
    const newConfig: GitHubSyncConfig = {
      owner: parsed.owner || rawOwner,
      repo: parsed.repo || rawRepo,
      branch: ghBranch.trim() || 'main',
      filePath: ghFilePath.trim() || 'yapim-arsivim-data.json',
      token: ghToken.trim(),
      lastSyncedAt: githubConfig?.lastSyncedAt,
      lastSyncedCommitSha: githubConfig?.lastSyncedCommitSha,
    };
    saveGitHubSyncConfig(newConfig);
    if (onSaveGitHubConfig) {
      onSaveGitHubConfig(newConfig);
    }
    setDialogOptions({
      type: 'alert',
      variant: 'success',
      title: 'GitHub Ayarları Kaydedildi',
      message: 'GitHub senkronizasyon ayarlarınız başarıyla tarayıcıya kaydedildi.',
    });
  };

  const handleTestGhConnection = async () => {
    setTestingGh(true);
    setGhTestResult(null);
    try {
      const rawRepo = ghRepo.trim();
      const rawOwner = ghOwner.trim();
      const parsed = parseOwnerAndRepo(rawRepo.includes('/') ? rawRepo : (rawOwner ? `${rawOwner}/${rawRepo}` : rawRepo));
      const cfg: GitHubSyncConfig = {
        owner: parsed.owner || rawOwner,
        repo: parsed.repo || rawRepo,
        branch: ghBranch.trim() || 'main',
        filePath: ghFilePath.trim() || 'yapim-arsivim-data.json',
        token: ghToken.trim(),
      };
      const res = await testGitHubConnection(cfg);
      setGhTestResult(res);
    } catch (err: any) {
      logError('SettingsModal.handleTestGhConnection', err);
      setGhTestResult({ success: false, message: err.message || 'Bağlantı hatası' });
    } finally {
      setTestingGh(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipFileInputRef = useRef<HTMLInputElement>(null);
  const tierRestoreInputRef = useRef<HTMLInputElement>(null);

  const currentTheme = viewSettings.theme || 'pure-dark';
  const cats = appData.categories[settingsMainTab] || [];

  const validCatIds = useMemo(() => new Set(cats.map((c) => c.id)), [cats]);
  const uncategorizedItems = useMemo(
    () =>
      appData.items.filter(
        (it) => it.mainTab === settingsMainTab && (!it.cat || !validCatIds.has(it.cat))
      ),
    [appData.items, settingsMainTab, validCatIds]
  );

  // Active tag field list based on media/game/book
  const currentTagFields =
    settingsMainTab === 'media'
      ? MEDIA_TAG_FIELDS
      : settingsMainTab === 'game'
      ? GAME_TAG_FIELDS
      : BOOK_TAG_FIELDS;

  // Make sure tagFieldKey matches active settingsMainTab
  useEffect(() => {
    if (settingsMainTab === 'media') {
      if (tagFieldKey !== 'firm' && tagFieldKey !== 'director' && tagFieldKey !== 'actors' && tagFieldKey !== 'genre') {
        setTagFieldKey('firm');
      }
    } else if (settingsMainTab === 'game') {
      if (tagFieldKey !== 'developer' && tagFieldKey !== 'genre') {
        setTagFieldKey('developer');
      }
    } else if (settingsMainTab === 'book') {
      if (tagFieldKey !== 'author' && tagFieldKey !== 'publisher' && tagFieldKey !== 'translator' && tagFieldKey !== 'genre') {
        setTagFieldKey('author');
      }
    }
  }, [settingsMainTab, tagFieldKey]);

  // Tag Management Handlers
  const handleRenameTag = (oldTag: string) => {
    setDialogOptions({
      type: 'prompt',
      title: 'Etiketi Yeniden Adlandır',
      promptDefaultValue: oldTag,
      promptPlaceholder: 'Yeni etiket adı...',
      confirmText: 'Kaydet',
      onConfirm: (newTag) => {
        if (!newTag || newTag === oldTag || !onUpdateItems) return;
        const updated = renameTagInItems(
          appData.items,
          settingsMainTab,
          tagFieldKey,
          oldTag,
          newTag
        );
        onUpdateItems(updated);
      },
    });
  };

  const handleDeleteTag = (tagToDelete: string) => {
    const countsMap = getFieldScopedTagCounts(appData.items, settingsMainTab, tagFieldKey);
    const count = countsMap.get(tagToDelete) || 0;

    setDialogOptions({
      type: 'confirm',
      title: 'Etiketi Sil',
      message: `"${tagToDelete}" etiketini bu alandaki ${count} yapımın tümünden kaldırmak istediğinize emin misiniz?`,
      isDestructive: true,
      confirmText: 'Etiketi Kaldır',
      onConfirm: () => {
        if (!onUpdateItems) return;
        const updated = removeTagFromItems(
          appData.items,
          settingsMainTab,
          tagFieldKey,
          tagToDelete
        );
        onUpdateItems(updated);
      },
    });
  };

  // Verify folder handle accessibility on mount / tab change (e.g. if folder was renamed, moved, or deleted)
  useEffect(() => {
    let isCancelled = false;
    if (dirHandle) {
      checkDirectoryHandleAccessibility(dirHandle).then((isValid) => {
        if (!isCancelled && !isValid && onDisconnectFolder) {
          onDisconnectFolder();
        }
      });
    }
    return () => {
      isCancelled = true;
    };
  }, [dirHandle, activeTab, onDisconnectFolder]);

  // Close with Escape key (blocked during restoring/importing or active dialog)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (restoringBackup || importingZip) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape' && !dialogOptions) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, dialogOptions, restoringBackup, importingZip]);

  // Category Actions
  const handleRenameCategory = (catId: string, currentName: string) => {
    setDialogOptions({
      type: 'prompt',
      title: 'Kategori Adını Değiştir',
      promptDefaultValue: currentName,
      promptPlaceholder: 'Yeni kategori adı...',
      confirmText: 'Güncelle',
      onConfirm: (newName) => {
        if (!newName || newName === currentName) return;
        const updated = cats.map((c) =>
          c.id === catId ? { ...c, name: newName } : c
        );
        onUpdateCategories(settingsMainTab, updated);
      },
    });
  };

  const handleToggleTierList = (cat: Category) => {
    if (!cat.tierEnabled) {
      // Enable tier list
      const updated = cats.map((c) =>
        c.id === cat.id
          ? {
              ...c,
              tierEnabled: true,
              tierRows: c.tierRows.length > 0 ? c.tierRows : createDefaultTierRows(),
            }
          : c
      );
      onUpdateCategories(settingsMainTab, updated);
    } else {
      // Disabling tier list: do not wipe card placements, keep item.tier preserved in data
      const updated = cats.map((c) =>
        c.id === cat.id ? { ...c, tierEnabled: false } : c
      );
      onUpdateCategories(settingsMainTab, updated);
    }
  };

  const handleDeleteCategory = (cat: Category) => {
    const itemCount = appData.items.filter(
      (it) => it.mainTab === settingsMainTab && it.cat === cat.id
    ).length;

    setDialogOptions({
      type: 'confirm',
      title: 'Kategoriyi Sil',
      message:
        itemCount > 0
          ? `"${cat.name}" kategorisinde ${itemCount} adet yapım var. Kategoriyi silerseniz yapımlar silinmez, "Kategorisiz" havuzuna aktarılır. Devam etmek istiyor musunuz?`
          : `"${cat.name}" kategorisini silmek istediğinize emin misiniz?`,
      isDestructive: true,
      confirmText: 'Kategoriyi Sil',
      onConfirm: () => {
        const updated = cats.filter((c) => c.id !== cat.id);
        onUpdateCategories(settingsMainTab, updated);

        if (onUpdateItems) {
          const updatedItems = appData.items.map((it) => {
            if (it.mainTab === settingsMainTab && it.cat === cat.id) {
              return { ...it, cat: '', sub: null, tier: null };
            }
            return it;
          });
          onUpdateItems(updatedItems);
        }
      },
    });
  };

  const handleCleanOrphanImages = async () => {
    if (!dirHandle) return;
    setCleaningImages(true);
    try {
      const res = await cleanOrphanImagesInFolder(dirHandle, appData.items, appData.customBadges);
      if (res.cleanedCount === 0) {
        setDialogOptions({
          type: 'alert',
          title: 'Disk Düzeni Kusursuz',
          message: 'Diskinizdeki "images/" alt klasörleri (afişler, karakterler, anki, rozetler) kontrol edildi: Hiçbir gereksiz/öksüz görsel bulunamadı. Tüm dosyalarınız düzenli.',
        });
      } else {
        setDialogOptions({
          type: 'alert',
          title: 'Öksüz Görsel Temizliği Tamamlandı',
          message: `Temizlik tamamlandı! Arşivde kaydı bulunmayan ${res.cleanedCount} adet artık görsel dosyası diskten silindi:`,
          fileList: res.deletedFiles,
        });
      }
    } catch (err: any) {
      logError('SettingsModal.handleCleanOrphanImages', err);
      setDialogOptions({
        type: 'alert',
        title: 'Temizlik Hatası',
        message: 'Disk temizliği sırasında bir hata oluştu: ' + (err.message || err),
      });
    } finally {
      setCleaningImages(false);
    }
  };

  const handleAddSubgroup = (catId: string) => {
    setDialogOptions({
      type: 'prompt',
      title: 'Yeni Alt Grup Ekle',
      promptPlaceholder: 'Ör: Yerli, Yabancı, Shonen, Souls...',
      confirmText: 'Ekle',
      onConfirm: (name) => {
        if (!name) return;
        const updated = cats.map((c) => {
          if (c.id === catId) {
            if (c.subgroups.includes(name)) {
              setDialogOptions({
                type: 'alert',
                title: 'Alt Grup Zaten Mevcut',
                message: `"${name}" alt grubu bu kategoride zaten mevcut.`,
              });
              return c;
            }
            return {
              ...c,
              subgroups: [...c.subgroups, name],
              tierSubgroups: c.tierSubgroups ? [...c.tierSubgroups, name] : undefined,
            };
          }
          return c;
        });
        onUpdateCategories(settingsMainTab, updated);
      },
    });
  };

  const handleRenameSubgroup = (catId: string, currentSubName: string) => {
    const targetCat = cats.find((c) => c.id === catId);
    if (!targetCat) return;

    setDialogOptions({
      type: 'prompt',
      title: 'Alt Grup Adını Değiştir',
      promptDefaultValue: currentSubName,
      promptPlaceholder: 'Yeni alt grup adı...',
      confirmText: 'Güncelle',
      onConfirm: (newName) => {
        const trimmed = newName ? newName.trim() : '';
        if (!trimmed || trimmed === currentSubName) return;

        // Check if another subgroup already has this name in this category
        if (targetCat.subgroups.includes(trimmed)) {
          setDialogOptions({
            type: 'alert',
            title: 'Alt Grup Zaten Mevcut',
            message: `"${trimmed}" alt grubu bu kategoride zaten mevcut. Lütfen farklı bir isim seçin.`,
          });
          return;
        }

        // 1. Update Category subgroups and tierSubgroups
        const updated = cats.map((c) => {
          if (c.id === catId) {
            const newSubgroups = c.subgroups.map((s) => (s === currentSubName ? trimmed : s));
            const newTierSubgroups = c.tierSubgroups
              ? c.tierSubgroups.map((s) => (s === currentSubName ? trimmed : s))
              : undefined;
            return {
              ...c,
              subgroups: newSubgroups,
              tierSubgroups: newTierSubgroups,
            };
          }
          return c;
        });
        onUpdateCategories(settingsMainTab, updated);

        // 2. Cascade rename across all items in this category
        let affectedCount = 0;
        if (onUpdateItems) {
          const updatedItems = appData.items.map((it) => {
            if (it.mainTab === settingsMainTab && it.cat === catId && it.sub === currentSubName) {
              affectedCount++;
              return {
                ...it,
                sub: trimmed,
                updatedAt: Date.now(),
              };
            }
            return it;
          });
          if (affectedCount > 0) {
            onUpdateItems(updatedItems);
          }
        }

        // 3. Informative success confirmation
        setDialogOptions({
          type: 'alert',
          variant: 'success',
          title: 'Alt Grup Adı Güncellendi',
          message:
            affectedCount > 0
              ? `"${currentSubName}" alt grubu başarıyla "${trimmed}" olarak güncellendi.\nBağlı ${affectedCount} adet yapım otomatik olarak yeni alt gruba aktarıldı.`
              : `"${currentSubName}" alt grubu başarıyla "${trimmed}" olarak güncellendi.`,
        });
      },
    });
  };

  const handleDeleteSubgroup = (catId: string, subName: string) => {
    setDialogOptions({
      type: 'confirm',
      title: 'Alt Grubu Sil',
      message: `"${subName}" alt grubunu silmek istediğinize emin misiniz? (İçindeki yapımlar silinmez, ana kategoriye aktarılır)`,
      isDestructive: true,
      confirmText: 'Alt Grubu Kaldır',
      onConfirm: () => {
        const updated = cats.map((c) =>
          c.id === catId
            ? {
                ...c,
                subgroups: c.subgroups.filter((s) => s !== subName),
                tierSubgroups: c.tierSubgroups ? c.tierSubgroups.filter((s) => s !== subName) : undefined,
              }
            : c
        );
        onUpdateCategories(settingsMainTab, updated);

        if (onUpdateItems) {
          const updatedItems = appData.items.map((it) => {
            if (it.mainTab === settingsMainTab && it.cat === catId && it.sub === subName) {
              return { ...it, sub: null };
            }
            return it;
          });
          onUpdateItems(updatedItems);
        }
      },
    });
  };

  const handleAddCategory = () => {
    setDialogOptions({
      type: 'prompt',
      title: `Yeni Kategori Ekle (${settingsMainTab === 'media' ? 'Medya' : 'Oyun'})`,
      promptPlaceholder: 'Ör: Belgesel, Korku, Souls, Bilim Kurgu...',
      confirmText: 'Oluştur',
      onConfirm: (name) => {
        if (!name) return;
        const id = `cat_${Date.now()}`;
        const newCat: Category = {
          id,
          name,
          subgroups: [],
          tierEnabled: false,
          tierRows: [],
        };
        onUpdateCategories(settingsMainTab, [...cats, newCat]);
      },
    });
  };

  const handleMoveCategory = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= cats.length) return;
    const newCats = [...cats];
    const [moved] = newCats.splice(index, 1);
    newCats.splice(targetIndex, 0, moved);
    onUpdateCategories(settingsMainTab, newCats);
  };

  const handleMoveSubgroup = (catId: string, subIndex: number, direction: 'left' | 'right') => {
    const cat = cats.find((c) => c.id === catId);
    if (!cat || !cat.subgroups) return;
    const targetIndex = direction === 'left' ? subIndex - 1 : subIndex + 1;
    if (targetIndex < 0 || targetIndex >= cat.subgroups.length) return;
    const newSubgroups = [...cat.subgroups];
    const [moved] = newSubgroups.splice(subIndex, 1);
    newSubgroups.splice(targetIndex, 0, moved);
    const updated = cats.map((c) => (c.id === catId ? { ...c, subgroups: newSubgroups } : c));
    onUpdateCategories(settingsMainTab, updated);
  };

  // Connect Folder
  const handleConnect = async () => {
    setConnecting(true);
    try {
      await onConnectFolder();
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        logError('SettingsModal.handleConnect', err);
        setDialogOptions({
          type: 'alert',
          title: 'Klasör Bağlantı Hatası',
          message: 'Klasör bağlantısı sırasında hata: ' + (err.message || err),
        });
      }
    } finally {
      setConnecting(false);
    }
  };

  // Export Single Unified ZIP (Database + Images + Tier Lists)
  const handleExportZip = async () => {
    setExportingZip(true);
    try {
      const dateStr = getFormattedDateForFilename();
      const filename = `Lore_Yedek_${dateStr}.zip`;
      await exportAppDataToZip(appData, filename);
    } catch (err: any) {
      logError('SettingsModal.handleExportZip', err);
      setDialogOptions({
        type: 'alert',
        title: 'Dışa Aktarma Hatası',
        message: 'ZIP dışa aktarma hatası: ' + (err.message || err),
      });
    } finally {
      setExportingZip(false);
    }
  };

  // Full Backup to connected folder (Backup/Lore_TumArsiv_YYYY-MM-DD_HH-mm-ss.zip)
  const handleTakeFullBackup = async () => {
    if (!dirHandle) return;
    setTakingFullBackup(true);
    try {
      const relativePath = await generateFullBackupInFolder(dirHandle, appData);
      setDialogOptions({
        type: 'alert',
        title: 'Yedekleme Başarıyla Alındı',
        message: `Tam sistem yedeğiniz başarıyla oluşturuldu!\n\nDosya Yolu: "${dirHandle.name}/${relativePath}"\n\nBu ZIP paketi içinde tüm veritabanınız, afiş görselleriniz ve kategorilerinizin Tier List dizilimleri ile PNG afişleri eksiksiz kaydedilmiştir.`,
      });
    } catch (err: any) {
      logError('SettingsModal.handleTakeFullBackup', err);
      setDialogOptions({
        type: 'alert',
        title: 'Yedekleme Hatası',
        message: 'Yedek alma sırasında hata oluştu: ' + (err.message || err),
      });
    } finally {
      setTakingFullBackup(false);
    }
  };

  // Open Folder Backups List Modal
  const handleOpenBackupsModal = async () => {
    if (!dirHandle) {
      setDialogOptions({
        type: 'alert',
        title: 'Klasör Bağlı Değil',
        message: 'Geçmiş yedeklerinizi görüntülemek ve geri yüklemek için lütfen önce ana arşiv klasörünüzü bağlayın.',
      });
      return;
    }
    setLoadingBackups(true);
    setIsBackupsModalOpen(true);
    try {
      const list = await listFolderBackups(dirHandle);
      setFolderBackups(list);
    } catch (err: any) {
      logError('SettingsModal.handleOpenBackupsModal', err);
      console.error('Error fetching backups:', err);
    } finally {
      setLoadingBackups(false);
    }
  };

  // Restore a specific backup from folder
  const handleRestoreBackup = (backup: FolderBackupItem) => {
    setIsBackupsModalOpen(false);
    setDialogOptions({
      type: 'confirm',
      title: 'Yedekten Geri Yükle',
      message: `"${backup.dateFormatted}" tarihli yedek yüklenecektir.\n\nMevcut kütüphane yapımlarınız, afişleriniz ve Tier List dizilimleriniz bu yedeğin kaydedildiği tarihteki durumuna geri dönecektir.\n\nOnaylıyor musunuz?`,
      confirmText: 'Evet, Geri Yükle',
      cancelText: 'Vazgeç',
      onCancel: () => {
        setIsBackupsModalOpen(true);
      },
      onConfirm: async () => {
        setRestoringBackup(true);
        try {
          const { appData: restoredData, restoredItemCount } = await restoreFromFolderBackup(
            backup,
            dirHandle
          );
          onReplaceAllData(restoredData);
          setDialogOptions({
            type: 'alert',
            title: 'Yedek Başarıyla Yüklendi',
            message: `"${backup.dateFormatted}" tarihli yedek başarıyla yüklendi!\n\nToplam ${restoredItemCount} yapım, afişler ve tüm Tier List dizilimleri geri yüklendi.`,
          });
        } catch (err: any) {
          logError('SettingsModal.handleRestoreBackup', err);
          setIsBackupsModalOpen(true);
          setDialogOptions({
            type: 'alert',
            title: 'Geri Yükleme Hatası',
            message: 'Yedek yüklenirken bir hata oluştu: ' + (err.message || err),
          });
        } finally {
          setRestoringBackup(false);
        }
      },
    });
  };

  // Process ZIP Backup File
  const processZipFile = async (file: File) => {
    setImportingZip(true);
    try {
      // Only read the item count first; images and memory are written after the user confirms
      const itemCount = await previewZipBackupItemCount(file);
      setDialogOptions({
        type: 'confirm',
        title: 'ZIP Yedek Paketi Yükle',
        message: `"${file.name}" dosyasında ${itemCount} yapım, afişler ve Tier List dizilimleri bulundu. Bu yedek mevcut arşive yüklensin mi?`,
        confirmText: 'Yedeği Yükle',
        onConfirm: async () => {
          setImportingZip(true);
          try {
            const data = await importAppDataFromZip(file, dirHandle);
            onReplaceAllData(data);
            setDialogOptions({
              type: 'alert',
              title: 'Yükleme Tamamlandı',
              message: 'ZIP yedek paketi başarıyla yüklendi! Tüm yapımlar, afişler ve Tier List dizilimleri aktarıldı.',
            });
          } catch (err: any) {
            logError('SettingsModal.processZipFile', err);
            setDialogOptions({
              type: 'alert',
              title: 'ZIP İçe Aktarma Hatası',
              message: 'ZIP içe aktarma hatası: ' + (err.message || err),
            });
          } finally {
            setImportingZip(false);
          }
        },
      });
    } catch (err: any) {
      logError('SettingsModal.processZipFile', err);
      setDialogOptions({
        type: 'alert',
        title: 'ZIP İçe Aktarma Hatası',
        message: 'ZIP içe aktarma hatası: ' + (err.message || err),
      });
    } finally {
      setImportingZip(false);
    }
  };

  // Upload External Unified ZIP
  const handleUploadZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await processZipFile(file);
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Process JSON Backup File
  const processJsonFile = async (file: File) => {
    try {
      const result = await parseUploadedJson(file, appData);
      const count = result.importedItems.length;

      if (result.isItemListOnly) {
        setDialogOptions({
          type: 'confirm',
          title: 'Yapımları Arşive Ekle',
          message: `"${file.name}" dosyasından ${count} adet yapım bulundu.\n\nBu yapımları mevcut arşivinize eklemek (birleştirmek) istiyor musunuz?`,
          confirmText: 'Yapımları Ekle',
          onConfirm: () => {
            const existingMap = new Map(appData.items.map((it) => [it.id, it]));
            result.importedItems.forEach((it) => {
              existingMap.set(it.id, it);
            });
            const mergedData: AppData = {
              ...appData,
              items: Array.from(existingMap.values()),
            };
            onReplaceAllData(mergedData);
            setDialogOptions({
              type: 'alert',
              title: 'İşlem Başarılı',
              message: `${count} yapım başarıyla arşivinize eklendi!`,
            });
          },
        });
      } else {
        setDialogOptions({
          type: 'confirm',
          title: 'Tüm Arşivi Yükle',
          message: `Yedek dosyasından ${count} yapım ve tüm kategori ayarları yüklenecek.\n\nMevcut verilerin üzerine yazılsın mı?`,
          isDestructive: true,
          confirmText: 'Üzerine Yaz',
          onConfirm: () => {
            onReplaceAllData(result.appData);
            setDialogOptions({
              type: 'alert',
              title: 'Yedek Yüklendi',
              message: 'Veriler başarıyla yüklendi!',
            });
          },
        });
      }
    } catch (err: any) {
      logError('SettingsModal.processJsonFile', err);
      setDialogOptions({
        type: 'alert',
        title: 'Geçersiz Dosya',
        message: 'Geçersiz dosya: ' + (err.message || err),
      });
    }
  };

  // Upload JSON
  const handleUploadJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await processJsonFile(file);
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Bilgisayardaki Backup klasörünü doğrudan yerel dosya gezgini penceresinde aç (Windows Gezgini)
  const handleOpenNativeBackupFolder = async () => {
    if (!dirHandle) {
      handleConnect();
      return;
    }
    try {
      let targetHandle: any = dirHandle;
      try {
        targetHandle = await dirHandle.getDirectoryHandle('Backup', { create: false });
      } catch {
        targetHandle = dirHandle;
      }

      if ('showOpenFilePicker' in window) {
        // Windows/OS dosya gezgini diyalogunu doğrudan Backup/ klasörüne konumlandırarak açar
        const handles = await (window as any).showOpenFilePicker({
          startIn: targetHandle,
          multiple: false,
          types: [
            {
              description: 'Yedek Dosyaları (*.zip, *.json)',
              accept: {
                'application/zip': ['.zip'],
                'application/json': ['.json'],
              },
            },
          ],
        });

        if (handles && handles.length > 0) {
          const fileHandle = handles[0];
          const file = await fileHandle.getFile();
          if (file.name.endsWith('.zip')) {
            await processZipFile(file);
          } else if (file.name.endsWith('.json')) {
            await processJsonFile(file);
          }
        }
      } else if ('showDirectoryPicker' in window) {
        await (window as any).showDirectoryPicker({
          startIn: targetHandle,
        });
      }
    } catch (err: any) {
      // AbortError: Kullanıcı Windows Gezgini penceresini kapattı veya iptal etti.
      // Herhangi bir hata veya onay uyarısı göstermeden sessizce çık.
      if (err.name === 'AbortError') return;
      logError('SettingsModal.handleOpenNativeBackupFolder', err);
      console.warn('Klasör gezgini hatası:', err);
    }
  };

  // Tier List JSON Import Handler with Detailed Reporting (Missing card names, placed names, pool names)
  const handleImportTierListFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetCategory: Category
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const backup = await parseTierListBackupFile(file);
      const categoryItems = appData.items.filter(
        (it) => it.mainTab === settingsMainTab && it.cat === targetCategory.id
      );

      const libraryItemMap = new Map<string, ArchiveItem>(categoryItems.map((it) => [it.id, it]));
      const backupItemMap = new Map<string, ArchiveItem>(backup.items.map((it) => [it.id, it]));

      // 1. Placed items
      const placedTitles: string[] = [];
      backup.items.forEach((bIt) => {
        if (bIt.tier && libraryItemMap.has(bIt.id)) {
          placedTitles.push(libraryItemMap.get(bIt.id)!.title);
        }
      });

      // 2. New pool items (in library, but not in backup)
      const newPoolTitles: string[] = [];
      categoryItems.forEach((libIt) => {
        if (!backupItemMap.has(libIt.id)) {
          newPoolTitles.push(libIt.title);
        }
      });

      // 3. Missing/deleted items (in backup, but not in library)
      const missingTitles: string[] = [];
      backup.items.forEach((bIt) => {
        if (!libraryItemMap.has(bIt.id)) {
          missingTitles.push(bIt.title || `ID: ${bIt.id}`);
        }
      });

      // Show confirmation with detailed preview
      setDialogOptions({
        type: 'tier-report',
        title: `"${targetCategory.name}" Tier Listesi İçe Aktarma`,
        message: `Yedekten satır düzeni ve sıralama ayarları uygulanacak. Ayrıntılar:`,
        confirmText: 'Yedekten Geri Yükle',
        tierReport: {
          categoryName: targetCategory.name,
          placedCount: placedTitles.length,
          placedTitles,
          newPoolCount: newPoolTitles.length,
          newPoolTitles,
          missingCount: missingTitles.length,
          missingTitles,
        },
        onConfirm: () => {
          // Restore tier rows from backup if available
          const updatedCats = cats.map((cat) =>
            cat.id === targetCategory.id
              ? {
                  ...cat,
                  tierEnabled: true,
                  tierRows:
                    backup.category.tierRows && backup.category.tierRows.length > 0
                      ? backup.category.tierRows
                      : cat.tierRows,
                }
              : cat
          );
          onUpdateCategories(settingsMainTab, updatedCats);

          // Update item tier placements
          if (onUpdateItems) {
            const updatedItems = appData.items.map((it) => {
              if (it.mainTab === settingsMainTab && it.cat === targetCategory.id) {
                const bItem = backupItemMap.get(it.id);
                return {
                  ...it,
                  tier: bItem ? bItem.tier : null, // Items not in backup are sent to pool
                };
              }
              return it;
            });
            onUpdateItems(updatedItems);
          }
        },
      });
    } catch (err: any) {
      logError('SettingsModal.handleImportTierListFile', err);
      setDialogOptions({
        type: 'alert',
        title: 'Tier List İçe Aktarma Hatası',
        message: 'Tier List içe aktarma hatası: ' + (err.message || err),
      });
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  return (
    <>
      <div
        id="settings-modal-overlay"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto transition-all duration-200"
        onClick={onClose}
      >
        <div
          id="settings-modal-box"
          className="relative w-full max-w-3xl h-[85vh] max-h-[92vh] min-h-[560px] bg-[#12151f] border border-white/15 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col transition-all"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-black/30">
            <h3 className="font-semibold text-base text-slate-100 flex items-center gap-2">
              <span
                onClick={handleSecretClick}
                onMouseDown={handleSecretPressStart}
                onMouseUp={handleSecretPressEnd}
                onMouseLeave={handleSecretPressEnd}
                onTouchStart={handleSecretPressStart}
                onTouchEnd={handleSecretPressEnd}
                onTouchCancel={handleSecretPressEnd}
                className="cursor-pointer select-none flex items-center gap-2"
                title=""
              >
                <Settings className="w-4 h-4 text-blue-400" />
                Ayarlar
              </span>
              {BUILD_TIME && (
                <span className="text-[11px] font-normal text-slate-500 tabular-nums select-none">
                  {BUILD_TIME}
                </span>
              )}
            </h3>
            <button
              id="close-settings-btn"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Navigation Tabs */}
          <div className="flex border-b border-white/10 px-4 pt-2 gap-1.5 bg-black/20 overflow-x-auto">
            <button
              id="tab-btn-categories"
              onClick={() => setActiveTab('categories')}
              className={`hidden sm:flex px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-b-2 items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'categories'
                  ? 'border-blue-500 text-blue-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Kategoriler
            </button>

            <button
              id="tab-btn-tags"
              onClick={() => setActiveTab('tags')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'tags'
                  ? 'border-blue-500 text-blue-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Tags className="w-3.5 h-3.5" /> Etiketler
            </button>

            <button
              id="tab-btn-themes"
              onClick={() => setActiveTab('themes')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'themes'
                  ? 'border-blue-500 text-blue-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Palette className="w-3.5 h-3.5" /> Görünüm & Rozetler
            </button>

            <button
              id="tab-btn-shortcuts"
              onClick={() => setActiveTab('shortcuts')}
              className={`hidden sm:flex px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-b-2 items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'shortcuts'
                  ? 'border-blue-500 text-blue-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" /> Kısayollar
            </button>

            <button
              id="tab-btn-storage"
              onClick={() => setActiveTab('storage')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg transition-colors border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'storage'
                  ? 'border-blue-500 text-blue-400 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" /> Veri & Dosya Sistemi
            </button>
          </div>

          {/* Body */}
          <div className="p-5 overflow-y-auto flex-1 custom-scrollbar space-y-4">
            {/* TAB 1: CATEGORIES */}
            {activeTab === 'categories' && (
              <div>
                {/* Media / Game toggle in settings */}
                <div className="flex gap-2 mb-4 p-1 bg-black/40 rounded-xl border border-white/10 w-fit">
                  <button
                    id="settings-media-tab-btn"
                    onClick={() => setSettingsMainTab('media')}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      settingsMainTab === 'media'
                        ? 'bg-white/15 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🎬 Medya Kategorileri
                  </button>
                  <button
                    id="settings-game-tab-btn"
                    onClick={() => setSettingsMainTab('game')}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      settingsMainTab === 'game'
                        ? 'bg-white/15 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🎮 Oyun Kategorileri
                  </button>
                  <button
                    id="settings-book-tab-btn"
                    onClick={() => setSettingsMainTab('book')}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      settingsMainTab === 'book'
                        ? 'bg-white/15 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    📚 Kitap Kategorileri
                  </button>
                </div>

                {/* Uncategorized / Orphan Items Alert & Action */}
                {uncategorizedItems.length > 0 && (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-400" /> {uncategorizedItems.length} adet sahipsiz / kategorisiz yapım mevcut
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Kategorisi silinmiş veya eşleşmeyen bu yapımları mevcut bir kategoriye tek tıkla topluca taşıyabilirsiniz.
                    </p>
                    {cats.length > 0 && (
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <span className="text-xs text-slate-400">Şu kategoriye aktar:</span>
                        {cats.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setDialogOptions({
                                type: 'confirm',
                                title: 'Sahipsiz Yapımları Aktar',
                                message: `${uncategorizedItems.length} adet sahipsiz yapım "${c.name}" kategorisine taşınsın mı?`,
                                confirmText: 'Aktar',
                                onConfirm: () => {
                                  if (onUpdateItems) {
                                    const updated = appData.items.map((it) => {
                                      if (
                                        it.mainTab === settingsMainTab &&
                                        (!it.cat || !validCatIds.has(it.cat))
                                      ) {
                                        return { ...it, cat: c.id, sub: null };
                                      }
                                      return it;
                                    });
                                    onUpdateItems(updated);
                                  }
                                },
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            ➡️ {c.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Categories list */}
                <div className="space-y-3">
                  {cats.map((c, idx) => {
                    const itemCount = appData.items.filter(
                      (it) => it.mainTab === settingsMainTab && it.cat === c.id
                    ).length;

                    return (
                      <div
                        key={c.id}
                        id={`manage-cat-${c.id}`}
                        className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          {/* Reorder Buttons + Name + Item count */}
                          <div className="flex items-center gap-2">
                            {/* Up / Down category order - Minimalist styling */}
                            <div className="flex items-center">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveCategory(idx, 'up');
                                }}
                                title="Kategoriyi Yukarı Taşı"
                                className={`p-1 rounded-md transition-colors ${
                                  idx === 0
                                    ? 'text-slate-600 cursor-not-allowed opacity-20'
                                    : 'text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer'
                                }`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === cats.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveCategory(idx, 'down');
                                }}
                                title="Kategoriyi Aşağı Taşı"
                                className={`p-1 rounded-md transition-colors ${
                                  idx === cats.length - 1
                                    ? 'text-slate-600 cursor-not-allowed opacity-20'
                                    : 'text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer'
                                }`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div
                              onClick={() => handleRenameCategory(c.id, c.name)}
                              className="flex items-center gap-2 cursor-pointer group"
                            >
                              <span className="font-semibold text-sm text-slate-100 group-hover:text-blue-400 transition-colors">
                                {c.name}
                              </span>
                              <span className="text-xs text-slate-400">
                                ({itemCount} yapım)
                              </span>
                              <span className="text-[10px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                ✎ Adı Değiştir
                              </span>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-2 sm:gap-3">
                            {c.tierEnabled && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => exportTierListBackup(settingsMainTab, c, appData.items)}
                                  title="Bu kategorinin Tier Listesini Yedekle (.json)"
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-blue-400 border border-blue-500/20 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Yedek Al</span>
                                </button>

                                <label
                                  title="Bu kategorinin Tier Listesi Yedeğini Yükle (.json)"
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-emerald-400 border border-emerald-500/20 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Upload className="w-3 h-3" />
                                  <span>Yedek Yükle</span>
                                  <input
                                    type="file"
                                    accept=".json"
                                    className="hidden"
                                    onChange={(e) => handleImportTierListFile(e, c)}
                                  />
                                </label>
                              </div>
                            )}

                            <div className="flex items-center gap-1.5">
                              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none hover:text-white">
                                <input
                                  type="checkbox"
                                  checked={c.tierEnabled}
                                  onChange={() => handleToggleTierList(c)}
                                  className="rounded border-white/20 text-blue-600 focus:ring-0 focus:ring-offset-0 bg-black/40"
                                />
                                <span>Tier List Aktif</span>
                              </label>

                              {/* Wrench icon: directly to the right of Tier List Aktif, only visible if subgroups exist */}
                              {c.subgroups && c.subgroups.length > 0 && (
                                <div className="relative inline-flex items-center">
                                  <button
                                    type="button"
                                    id={`tier-subgroup-wrench-${c.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveTierSubgroupCatId((prev) => (prev === c.id ? null : c.id));
                                    }}
                                    title="Tier List'e Dahil Edilecek Alt Gruplar"
                                    className={`p-1 rounded-md transition-all cursor-pointer flex items-center justify-center ${
                                      activeTierSubgroupCatId === c.id
                                        ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40 shadow-sm'
                                        : c.tierSubgroups && c.tierSubgroups.length < c.subgroups.length
                                        ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-400/10'
                                        : 'text-slate-400 hover:text-white hover:bg-white/10'
                                    }`}
                                  >
                                    <Wrench className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Compact Popover Dropdown without backdrop darkening/blur */}
                                  {activeTierSubgroupCatId === c.id && (
                                    <div
                                      ref={tierSubgroupPopoverRef}
                                      id={`tier-subgroup-popover-${c.id}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute top-full right-0 mt-1.5 w-64 p-3 bg-[#161822] border border-white/15 rounded-xl shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100 text-left"
                                    >
                                      {/* Header */}
                                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                                        <span className="text-xs font-semibold text-slate-200">
                                          Tier List'e Dahil Edilecek Alt Gruplar
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setActiveTierSubgroupCatId(null)}
                                          className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      {/* Subgroups List */}
                                      <div className="space-y-0.5 max-h-48 overflow-y-auto custom-scrollbar">
                                        {c.subgroups.map((sub) => {
                                          const enabledSubs = c.tierSubgroups ?? c.subgroups;
                                          const isChecked = enabledSubs.includes(sub);

                                          return (
                                            <label
                                              key={sub}
                                              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 cursor-pointer select-none transition-colors"
                                            >
                                              <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={() => {
                                                  const currentSelected = c.tierSubgroups ?? [...c.subgroups];
                                                  let updatedSelected: string[];
                                                  if (currentSelected.includes(sub)) {
                                                    updatedSelected = currentSelected.filter((s) => s !== sub);
                                                  } else {
                                                    updatedSelected = [...currentSelected, sub];
                                                  }
                                                  const updatedCats = cats.map((cat) =>
                                                    cat.id === c.id
                                                      ? { ...cat, tierSubgroups: updatedSelected }
                                                      : cat
                                                  );
                                                  onUpdateCategories(settingsMainTab, updatedCats);
                                                }}
                                                className="rounded border-white/25 text-blue-600 focus:ring-0 focus:ring-offset-0 bg-black/40 w-3.5 h-3.5 cursor-pointer"
                                              />
                                              <span className="font-medium truncate">{sub}</span>
                                            </label>
                                          );
                                        })}
                                      </div>

                                      {/* Security warning notice if at least one subgroup is unchecked */}
                                      {c.subgroups.some(
                                        (sub) => !(c.tierSubgroups ?? c.subgroups).includes(sub)
                                      ) && (
                                        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-start gap-1.5 text-[11px] text-amber-300/90 leading-snug">
                                          <span className="shrink-0 text-xs">⚠️</span>
                                          <span>Mevcut sıralamalarınız silinmez, yalnızca Tier List görünümünden gizlenir.</span>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              onClick={() => handleDeleteCategory(c)}
                              title="Kategoriyi Sil"
                              className="p-1 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Subgroups */}
                        <div className="pt-2 border-t border-white/5">
                          <div className="text-[11px] text-slate-400 mb-1.5 font-medium flex items-center justify-between">
                            <span>Alt Gruplar:</span>
                            <button
                              onClick={() => handleAddSubgroup(c.id)}
                              className="text-blue-400 hover:text-blue-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> Alt Grup Ekle
                            </button>
                          </div>

                          {c.subgroups && c.subgroups.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {c.subgroups.map((sub, subIdx) => (
                                <span
                                  key={sub}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-200"
                                >
                                  {/* Reorder Subgroup */}
                                  <button
                                    type="button"
                                    disabled={subIdx === 0}
                                    onClick={() => handleMoveSubgroup(c.id, subIdx, 'left')}
                                    className={`p-0.5 rounded transition-colors ${
                                      subIdx === 0 ? 'text-slate-600 opacity-30 cursor-not-allowed' : 'text-slate-400 hover:text-white cursor-pointer'
                                    }`}
                                    title="Sola / Öne Taşı"
                                  >
                                    <ChevronLeft className="w-3 h-3" />
                                  </button>

                                  <span
                                    onClick={() => handleRenameSubgroup(c.id, sub)}
                                    className="font-medium px-1 py-0.5 rounded hover:text-blue-400 hover:bg-white/10 transition-colors cursor-pointer select-none"
                                    title="Alt grubun adını değiştirmek için tıklayın"
                                  >
                                    {sub}
                                  </span>

                                  <button
                                    type="button"
                                    disabled={subIdx === c.subgroups.length - 1}
                                    onClick={() => handleMoveSubgroup(c.id, subIdx, 'right')}
                                    className={`p-0.5 rounded transition-colors ${
                                      subIdx === c.subgroups.length - 1 ? 'text-slate-600 opacity-30 cursor-not-allowed' : 'text-slate-400 hover:text-white cursor-pointer'
                                    }`}
                                    title="Sağa / Arkaya Taşı"
                                  >
                                    <ChevronRight className="w-3 h-3" />
                                  </button>

                                  {/* Delete */}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSubgroup(c.id, sub)}
                                    className="ml-1 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                                    title="Alt grubu kaldır"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-500 italic">
                              Tanımlı alt grup yok.
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <button
                    id="add-new-category-btn"
                    onClick={handleAddCategory}
                    className="w-full py-2.5 border border-dashed border-white/20 hover:border-blue-500/50 rounded-xl text-slate-300 hover:text-blue-400 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-blue-500/5 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Yeni Kategori Ekle ({settingsMainTab === 'media' ? 'Medya' : settingsMainTab === 'game' ? 'Oyun' : 'Kitap'})
                  </button>
                </div>
              </div>
            )}

            {/* TAB: TAGS (FIELD-SCOPED) */}
            {activeTab === 'tags' && (
              <div className="space-y-4">
                {/* Header: Media / Game / Book toggle + Search Input */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <div className="flex gap-2 p-1 bg-black/40 rounded-xl border border-white/10 w-full sm:w-fit shrink-0">
                    <button
                      onClick={() => {
                        setSettingsMainTab('media');
                        setTagFieldKey('firm');
                        setActiveTagPopover(null);
                      }}
                      className={`flex-1 sm:flex-none justify-center px-2 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                        settingsMainTab === 'media'
                          ? 'bg-white/15 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" /> <span>Medya<span className="hidden sm:inline"> Etiketleri</span></span>
                    </button>
                    <button
                      onClick={() => {
                        setSettingsMainTab('game');
                        setTagFieldKey('developer');
                        setActiveTagPopover(null);
                      }}
                      className={`flex-1 sm:flex-none justify-center px-2 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                        settingsMainTab === 'game'
                          ? 'bg-white/15 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Gamepad2 className="w-3.5 h-3.5" /> <span>Oyun<span className="hidden sm:inline"> Etiketleri</span></span>
                    </button>
                    <button
                      onClick={() => {
                        setSettingsMainTab('book');
                        setTagFieldKey('author');
                        setActiveTagPopover(null);
                      }}
                      className={`flex-1 sm:flex-none justify-center px-2 sm:px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                        settingsMainTab === 'book'
                          ? 'bg-white/15 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" /> <span>Kitap<span className="hidden sm:inline"> Etiketleri</span></span>
                    </button>
                  </div>

                  {/* Tag Search Input with Clear button */}
                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={tagSearchQuery}
                      onChange={(e) => setTagSearchQuery(e.target.value)}
                      placeholder="Etiket ara..."
                      className="w-full pl-8.5 pr-7 py-1.5 bg-black/40 border border-white/10 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500/50 transition-colors"
                    />
                    {tagSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setTagSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                        title="Aramayı Temizle"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Field selector tabs */}
                <div className="flex gap-1.5 border-b border-white/10 pb-2 overflow-x-auto">
                  {currentTagFields.map((field) => (
                    <button
                      key={field.key}
                      onClick={() => {
                        setTagFieldKey(field.key);
                        setActiveTagPopover(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                        tagFieldKey === field.key
                          ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40 shadow-sm'
                          : 'bg-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/10 border border-white/5'
                      }`}
                    >
                      <span>{field.label}</span>
                      <span className="text-[10px] px-1.5 py-0.2 bg-black/40 rounded-full text-slate-400 font-mono">
                        {getFieldScopedTags(appData.items, settingsMainTab, field.key).length}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Active Field Tags List */}
                {(() => {
                  const rawTagsList = getFieldScopedTags(appData.items, settingsMainTab, tagFieldKey);
                  const tagCounts = getFieldScopedTagCounts(appData.items, settingsMainTab, tagFieldKey);

                  const trimmedQuery = tagSearchQuery.trim().toLowerCase();
                  const filteredTags = trimmedQuery
                    ? rawTagsList.filter((t) => t.toLowerCase().includes(trimmedQuery))
                    : rawTagsList;

                  if (rawTagsList.length === 0) {
                    return (
                      <div className="py-12 text-center text-slate-500 text-xs">
                        Bu alanda kayıtlı etiket bulunmuyor. Yapım detayından etiket ekleyebilirsiniz.
                      </div>
                    );
                  }

                  if (filteredTags.length === 0) {
                    return (
                      <div className="py-12 text-center text-slate-500 text-xs">
                        "{tagSearchQuery}" aramasına uygun etiket bulunamadı.
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {filteredTags.map((tag) => {
                        const count = tagCounts.get(tag) || 0;
                        const isPopoverOpen = activeTagPopover === tag;
                        const isTagCurrentlySearched = searchQuery
                          .split(',')
                          .map((s) => s.trim().toLowerCase())
                          .includes(tag.toLowerCase());

                        const associatedItems = isPopoverOpen
                          ? appData.items.filter((it) => {
                              if (it.mainTab !== settingsMainTab) return false;
                              const arr = (it[tagFieldKey] as string[]) || [];
                              return Array.isArray(arr) && arr.includes(tag);
                            })
                          : [];

                        const currentUnit = settingsMainTab === 'book' ? 'kitap' : settingsMainTab === 'game' ? 'oyun' : 'yapım';

                        return (
                          <div
                            key={tag}
                            onClick={() => {
                              if (onSearchTag) {
                                onSearchTag(tag, settingsMainTab);
                              }
                            }}
                            title={`"${tag}" etiketine göre filtrele`}
                            className={`relative flex items-center justify-between p-2.5 rounded-xl border transition-all group cursor-pointer ${
                              isTagCurrentlySearched
                                ? 'bg-blue-600/20 border-blue-500/50 shadow-sm ring-1 ring-blue-500/40 text-blue-200'
                                : 'bg-white/5 border-white/10 hover:border-blue-500/40 hover:bg-blue-500/5'
                            }`}
                          >
                            <div className="flex items-center gap-2 overflow-hidden flex-1 min-w-0 pr-2">
                              <Tag
                                className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:scale-110 ${
                                  isTagCurrentlySearched ? 'text-blue-400' : 'text-slate-400 group-hover:text-blue-400'
                                }`}
                              />
                              <span
                                className={`text-xs font-medium truncate transition-colors ${
                                  isTagCurrentlySearched
                                    ? 'text-blue-200 font-semibold'
                                    : 'text-slate-200 group-hover:text-blue-300'
                                }`}
                              >
                                {tag}
                              </span>
                            </div>

                            {/* Sağ: Yapım Sayacı (Düzenleme ikonunun solunda) & İşlem Butonları */}
                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {/* Yapım / Oyun / Kitap Sayacı ve Popover */}
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveTagPopover(isPopoverOpen ? null : tag);
                                  }}
                                  className={`text-[10px] px-2 py-0.5 rounded-md shrink-0 font-mono font-semibold transition-all cursor-pointer ${
                                    isPopoverOpen
                                      ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-400'
                                      : 'bg-white/10 text-slate-300 hover:bg-blue-500/20 hover:text-blue-300 hover:border-blue-400/30'
                                  }`}
                                  title={`Bu etikete sahip ${currentUnit}ları gör`}
                                >
                                  {count} {currentUnit}
                                </button>

                                {/* Popover list of associated items */}
                                {isPopoverOpen && (
                                  <div
                                    className="absolute right-0 top-full mt-1.5 z-40 w-72 max-w-sm bg-[#181b24] border border-white/20 rounded-xl shadow-2xl p-2.5 space-y-1.5 animate-in fade-in zoom-in-95 duration-100 text-left"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-[11px] font-semibold text-slate-300 px-1">
                                      <span className="truncate">
                                        "{tag}" {currentUnit === 'kitap' ? 'Kitapları' : currentUnit === 'oyun' ? 'Oyunları' : 'Yapımları'} ({associatedItems.length})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setActiveTagPopover(null)}
                                        className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                                      {associatedItems.length === 0 ? (
                                        <div className="py-3 text-center text-[11px] text-slate-500">
                                          Bağlı {currentUnit} bulunamadı.
                                        </div>
                                      ) : (
                                        associatedItems.map((item, idx) => (
                                          <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => {
                                              const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
                                              setActiveTagPopover(null);
                                              if (isMobile) {
                                                if (onPreviewItem) {
                                                  onPreviewItem(item);
                                                } else if (onSelectItem) {
                                                  onSelectItem(item);
                                                }
                                              } else {
                                                if (onSelectItem) {
                                                  onSelectItem(item, tag);
                                                }
                                              }
                                            }}
                                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-blue-600/20 hover:text-blue-200 border border-transparent hover:border-blue-500/30 transition-all cursor-pointer flex items-center gap-2 group/item"
                                          >
                                            <span className="text-[11px] text-slate-400 font-mono font-medium group-hover/item:text-blue-400 shrink-0">
                                              {idx + 1}.
                                            </span>
                                            <span className="truncate font-medium">{item.title}</span>
                                          </button>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Actions: Edit & Delete buttons (hidden on mobile, visible on desktop) */}
                              <div className="hidden sm:flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleRenameTag(tag)}
                                  title="Etiketi Yeniden Adlandır"
                                  className="p-1 text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 rounded transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTag(tag)}
                                  title="Etiketi Sil (Tüm yapımlardan kaldırılır)"
                                  className="p-1 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: APPEARANCE & THEMES */}
            {activeTab === 'themes' && (
              <div className="space-y-4">
                {/* 1. Ekran Altı Hızlı Görünüm Çubuğu (En yukarıda) */}
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <div className="space-y-0.5 pr-2">
                    <span className="text-xs font-semibold text-slate-100 block">
                      Ekran Altı Hızlı Görünüm Çubuğu
                    </span>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Ana ekranın altındaki yüzen hızlı özelleştirme çubuğunu açar veya gizler.
                    </p>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={viewSettings.showQuickAppearanceBar !== false}
                      onChange={(e) => {
                        const isChecked = e.target.checked;
                        onUpdateViewSettings({ showQuickAppearanceBar: isChecked });
                        if (isChecked) {
                          onClose();
                        }
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-neutral-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {/* Ayırıcı Çizgi (Yalnızca Masaüstü) */}
                <hr className="border-white/10 my-1 hidden md:block" />

                {/* 2. Özel Rozetler & Nişan Yönetimi Başlığı (Yalnızca Masaüstü) */}
                <div className="hidden md:flex items-center justify-between pt-1">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-slate-100 uppercase tracking-wider">
                        Özel Rozetler & Nişan Yönetimi
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Kütüphanenizdeki yapımlara özel unvanlar, ödüller ve şeref nişanları verin.
                    </p>
                  </div>
                </div>

                {/* Rozet Parıltısı (Glow) Efekti Switch (Hem Mobil Hem Masaüstü) */}
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <div className="space-y-0.5 pr-2">
                    <span className="text-xs font-semibold text-slate-100 block">
                      Rozet Parıltısı (Glow) Efekti
                    </span>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Kart afişindeki rozetlere renkli neon/madalya ışıma efekti verir.
                    </p>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={viewSettings.badgeGlowEnabled !== false}
                      onChange={(e) => onUpdateViewSettings({ badgeGlowEnabled: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5.5 bg-neutral-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4.5 after:w-4.5 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {/* Rozet Listesi & Yönetimi (Yalnızca Masaüstü: hidden md:block) */}
                <div className="hidden md:block space-y-4">
                    {/* Rozetler Listesi */}
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                    {/* Filtre ve Başlık */}
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-200">Rozetler</span>
                      </div>

                      {/* Kapsam Filtreleri */}
                      <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
                        <button
                          type="button"
                          onClick={() => setBadgeFilterTab('all')}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            badgeFilterTab === 'all'
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Hepsi ({badgeCounts.all})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBadgeFilterTab('media')}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            badgeFilterTab === 'media'
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          🎬 Medya ({badgeCounts.media})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBadgeFilterTab('game')}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            badgeFilterTab === 'game'
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          🎮 Oyun ({badgeCounts.game})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBadgeFilterTab('book')}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            badgeFilterTab === 'book'
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          📚 Kitap ({badgeCounts.book})
                        </button>
                      </div>
                    </div>

                    {/* Liste */}
                    {filteredBadges.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400 bg-black/20 rounded-xl border border-white/5 space-y-1">
                        <p className="font-semibold text-slate-300">Henüz bir rozet tanımlamadınız</p>
                        <p className="text-[11px] text-slate-500">
                          Aşağıdaki "Yeni Rozet Oluştur" butonuna tıklayarak ilk rozetinizi oluşturabilirsiniz.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {filteredBadges.map((badge) => {
                          const colorOpt = getBadgeColorOption(badge.color);
                          const usedCount = badgeUsageMap.get(badge.id) || 0;
                          const isPopoverOpen = activeBadgePopover === badge.id;
                          const associatedItems = isPopoverOpen
                            ? appData.items.filter((it) => it.badges && it.badges.includes(badge.id))
                            : [];

                          const targetTabLabel =
                            badge.targetTab === 'media'
                              ? '🎬 Medya'
                              : badge.targetTab === 'game'
                              ? '🎮 Oyun'
                              : '📚 Kitap';

                          const isEditingThisBadge = isBadgeAccordionOpen && editingBadgeId === badge.id;

                          return (
                            <div
                              key={badge.id}
                              className={`relative p-3 rounded-xl border transition-all flex items-center justify-between gap-3 group/row ${
                                isEditingThisBadge
                                  ? 'bg-blue-950/40 border-blue-500/60 ring-1 ring-blue-500/40 shadow-lg'
                                  : 'bg-black/40 border-white/10 hover:border-white/25'
                              }`}
                            >
                              {/* Sol: İkon + Ad + Kapsam + Glow Rengi */}
                              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => handleBadgeClick(badge)}
                                  title={`"${badge.name}" rozetini büyük incele`}
                                  className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center shrink-0 select-none cursor-pointer transition-transform duration-200 hover:scale-115 active:scale-95 group/badge-icon rounded-xl hover:bg-white/5 p-1 focus:outline-none"
                                >
                                  {badge.iconData ? (
                                    <img
                                      src={badge.iconData}
                                      alt={badge.name}
                                      className="w-full h-full object-contain pointer-events-none transition-transform duration-200 group-hover/badge-icon:scale-105"
                                      style={{
                                        transform: badge.scale && badge.scale !== 1 ? `scale(${badge.scale})` : undefined,
                                        filter: `drop-shadow(0 0 8px ${colorOpt.hex}) drop-shadow(0 0 16px ${colorOpt.hex}80) drop-shadow(0 2px 6px rgba(0,0,0,0.9))`,
                                      }}
                                    />
                                  ) : (
                                    <span className="text-3xl">🏆</span>
                                  )}
                                </button>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => handleBadgeClick(badge)}
                                      title={`"${badge.name}" rozetini büyük incele`}
                                      className="text-sm font-bold text-slate-100 hover:text-white hover:underline truncate cursor-pointer text-left transition-colors focus:outline-none"
                                    >
                                      {badge.name}
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                                        badge.targetTab === 'media'
                                          ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                          : badge.targetTab === 'game'
                                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                      }`}
                                    >
                                      {targetTabLabel}
                                    </span>
                                    <span
                                      className="text-[10px] px-2 py-0.5 rounded-full font-medium border"
                                      style={{
                                        color: colorOpt.hex,
                                        borderColor: `${colorOpt.hex}40`,
                                        backgroundColor: `${colorOpt.hex}15`,
                                      }}
                                    >
                                      {colorOpt.emoji} {colorOpt.name} Glow
                                    </span>
                                    {badge.scale && badge.scale > 1 && (
                                      <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-medium text-slate-300 bg-white/5 border border-white/10">
                                        Ölçek: %{Math.round(badge.scale * 100)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Sağ: Yapım Sayacı & İşlem Butonları */}
                              <div className="flex items-center gap-2 shrink-0">
                                {/* Bağlı yapımlar sayacı & popover */}
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveBadgePopover((prev) => (prev === badge.id ? null : badge.id))
                                    }
                                    className={`text-[11px] px-2 py-0.5 rounded-md border transition-all cursor-pointer flex items-center gap-1 font-medium leading-tight ${
                                      usedCount > 0
                                        ? 'bg-blue-600/15 border-blue-500/30 text-blue-300 hover:bg-blue-600/25 hover:text-blue-200'
                                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-300'
                                    }`}
                                    title="Bu rozete sahip yapımları gör"
                                  >
                                    <span className="font-semibold">{usedCount}</span> yapım
                                  </button>

                                  {/* Popover */}
                                  {isPopoverOpen && (
                                    <div
                                      ref={badgePopoverRef}
                                      className="absolute right-0 top-full mt-2 z-50 w-72 max-w-sm bg-[#161822] border border-white/20 rounded-xl shadow-2xl p-3 space-y-2 animate-in fade-in zoom-in-95 duration-100 text-left"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-xs font-semibold text-slate-200">
                                        <div className="flex items-center gap-1.5 truncate">
                                          <Award className="w-3.5 h-3.5 text-amber-400" />
                                          <span className="truncate">"{badge.name}" ({associatedItems.length})</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => setActiveBadgePopover(null)}
                                          className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>

                                      <div className="max-h-52 overflow-y-auto custom-scrollbar space-y-1">
                                        {associatedItems.length === 0 ? (
                                          <div className="py-4 text-center text-xs text-slate-500">
                                            Bu rozete henüz bağlı yapım yok.
                                          </div>
                                        ) : (
                                          associatedItems.map((item, idx) => (
                                            <button
                                              key={item.id}
                                              type="button"
                                              onClick={() => {
                                                setActiveBadgePopover(null);
                                                if (onPreviewItem) {
                                                  onPreviewItem(item);
                                                } else if (onSelectItem) {
                                                  onSelectItem(item);
                                                }
                                              }}
                                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-blue-600/20 hover:text-blue-200 border border-transparent hover:border-blue-500/30 transition-all cursor-pointer flex items-center gap-2 group/item"
                                            >
                                              <span className="text-[11px] text-slate-400 font-mono group-hover/item:text-blue-400 shrink-0">
                                                {idx + 1}.
                                              </span>
                                              <span className="truncate font-medium">{item.title}</span>
                                            </button>
                                          ))
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Düzenle Butonu */}
                                <button
                                  type="button"
                                  onClick={() => handleEditBadge(badge)}
                                  title="Rozeti Düzenle"
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                    isEditingThisBadge
                                      ? 'text-blue-300 bg-blue-500/25 ring-1 ring-blue-500/40'
                                      : 'text-slate-400 hover:text-blue-400 hover:bg-white/5'
                                  }`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>

                                {/* Sil Butonu */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBadgeClick(badge)}
                                  title="Rozeti Sil"
                                  className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Yeni Rozet Oluştur Butonu (Form Kapalıyken - Tek İkonlu) */}
                  {!isBadgeAccordionOpen && (
                    <button
                      type="button"
                      onClick={handleOpenNewBadgeForm}
                      className="w-full py-2.5 px-4 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 hover:text-white border border-blue-500/30 hover:border-blue-500/50 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.99]"
                    >
                      <Plus className="w-4 h-4 text-blue-400" />
                      <span>Yeni Rozet Oluştur</span>
                    </button>
                  )}

                  {/* Açılır Akordiyon Formu (Form Açıkken - 2 Sütunlu Dengeli Mimari) */}
                  {isBadgeAccordionOpen && (
                    <div
                      ref={badgeFormRef}
                      className="p-4 rounded-xl bg-black/40 border border-white/15 space-y-4 shadow-xl transition-all animate-in fade-in zoom-in-98 duration-150 scroll-mt-2"
                      onPaste={handleBadgePasteEvent}
                    >
                      {/* Form Başlığı */}
                      <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <div className="flex items-center gap-2">
                          <Award className="w-4 h-4 text-amber-400" />
                          <span className="text-xs font-bold text-slate-100">
                            {editingBadgeId ? 'Rozeti Düzenle' : 'Yeni Rozet Oluştur'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={resetBadgeForm}
                          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
                          title="Kapat"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <form onSubmit={handleSaveBadgeSubmit} className="space-y-4">
                        {/* 1. Kapsam (Yazısız, direkt 3 buton) */}
                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              { id: 'media', label: '🎬 Medya' },
                              { id: 'game', label: '🎮 Oyun' },
                              { id: 'book', label: '📚 Kitap' },
                            ] as const
                          ).map((tab) => {
                            const isSelected = badgeTargetTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setBadgeTargetTab(tab.id)}
                                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all border cursor-pointer text-center ${
                                  isSelected
                                    ? 'bg-blue-600/30 border-blue-500/60 text-white shadow-sm ring-1 ring-blue-500/40'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/10'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Hidden file input */}
                        <input
                          type="file"
                          ref={badgeFileInputRef}
                          onChange={handleBadgeFileSelect}
                          accept="image/*"
                          className="hidden"
                        />

                        {/* 2. İki Sütunlu Yapı: Sol Canlı Önizleme + Yükle/Yapıştır, Sağ Başlık + Glow Renkleri */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-stretch">
                          {/* Sol Sütun: Canlı Önizleme Sahnesi & Altında Yükle / Yapıştır Butonları */}
                          {(() => {
                            const previewColorOpt = getBadgeColorOption(badgeColor);
                            return (
                              <div className="sm:col-span-4 flex flex-col gap-2">
                                <div
                                  className="flex flex-col items-center justify-between p-2.5 pb-2 rounded-xl border border-white/10 relative min-h-[160px] flex-1"
                                >
                                  {/* Arka plan gradyanı (Köşeleri taşmayan şık zemin) */}
                                  <div
                                    className="absolute inset-0 rounded-xl overflow-hidden pointer-events-none"
                                    style={{
                                      background: `radial-gradient(circle at center, ${previewColorOpt.hex}22 0%, rgba(0,0,0,0.65) 75%)`,
                                    }}
                                  />

                                  {/* AI Tooltip (i) Butonu - Sağ Üst Köşe (Kesintisiz Görünmez Hitbox Köprüsü & Tıklama Desteği) */}
                                  <div ref={aiTipRef} className="absolute top-2 right-2 z-30 group/aitip">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setShowAiPromptTooltip((prev) => !prev);
                                      }}
                                      className="p-1 text-slate-400 hover:text-amber-300 rounded transition-colors cursor-pointer"
                                      aria-label="AI Üretim İpucu"
                                    >
                                      <Info className="w-3.5 h-3.5 text-amber-400/80" />
                                    </button>
                                    <div
                                      className={`absolute right-0 sm:right-auto sm:left-full top-7 sm:top-0 sm:ml-2 z-50 w-64 p-3 rounded-xl bg-slate-900/98 border border-amber-500/30 text-[11px] text-slate-200 font-normal leading-relaxed shadow-2xl backdrop-blur-md transition-all
                                      before:content-[''] before:absolute before:-top-3 before:right-0 before:w-28 before:h-4 sm:before:-top-2 sm:before:-left-3 sm:before:w-3.5 sm:before:h-[calc(100%+16px)]
                                      ${
                                        showAiPromptTooltip
                                          ? 'opacity-100 pointer-events-auto'
                                          : 'opacity-0 pointer-events-none group-hover/aitip:pointer-events-auto group-hover/aitip:opacity-100'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-2 mb-1.5">
                                        <span className="font-bold text-amber-300 flex items-center gap-1">
                                          <span>💡</span> AI Üretim İpucu
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleCopyAiPrompt();
                                          }}
                                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                                            copiedPromptFeedback
                                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                              : 'bg-white/10 hover:bg-white/15 border-white/15 text-slate-300 hover:text-white'
                                          }`}
                                          aria-label="AI Prompt Parçacığını Kopyala"
                                        >
                                          {copiedPromptFeedback ? (
                                            <>
                                              <Check className="w-2.5 h-2.5 text-emerald-400" />
                                              <span>Kopyalandı!</span>
                                            </>
                                          ) : (
                                            <>
                                              <Copy className="w-2.5 h-2.5" />
                                              <span>Kopyala</span>
                                            </>
                                          )}
                                        </button>
                                      </div>
                                      <p className="text-slate-300 text-[11px] leading-relaxed">
                                        Görselinizi 1:1 (kare) oranında, yazısız (no text) ve şeffaf arka planlı (PNG) olarak üretin.
                                      </p>
                                    </div>
                                  </div>

                                  {/* Büyütülmüş Rozet İkonu & 1:1 Kılavuz Çerçevesi */}
                                  <div className="flex-1 flex items-center justify-center w-full py-0.5">
                                    <div className="w-28 h-28 relative flex items-center justify-center transition-all select-none">
                                      {/* 1:1 Kesik Çizgili Kılavuz Kare (Keyline Safe Box) */}
                                      <div
                                        className="absolute inset-0 border border-dashed border-white/25 rounded-xl pointer-events-none"
                                        title="1:1 Standart Referans Alanı"
                                      />

                                      {badgeIconData ? (
                                        <img
                                          src={badgeIconData}
                                          alt="Önizleme"
                                          className="w-full h-full object-contain transition-transform duration-150"
                                          style={{
                                            transform: `scale(${badgeScale})`,
                                            filter: `drop-shadow(0 0 16px ${previewColorOpt.hex}) drop-shadow(0 0 32px ${previewColorOpt.hex}80) drop-shadow(0 4px 10px rgba(0,0,0,0.95))`,
                                          }}
                                        />
                                      ) : (
                                        <span className="text-6xl drop-shadow-md">🏆</span>
                                      )}
                                    </div>
                                  </div>

                                  {/* Parıltı Rozet Etiketi (Kutunun En Tabanında) */}
                                  <span
                                    className="text-[11px] font-semibold mt-auto mb-0.5 px-3 py-0.5 rounded-full border text-center transition-all shrink-0 shadow-sm"
                                    style={{
                                      color: previewColorOpt.hex,
                                      borderColor: `${previewColorOpt.hex}50`,
                                      backgroundColor: `${previewColorOpt.hex}15`,
                                    }}
                                  >
                                    {previewColorOpt.emoji} {previewColorOpt.name} Glow
                                  </span>
                                </div>

                                {/* Yükle & Yapıştır Butonları - Görselin Hemen Altında */}
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => badgeFileInputRef.current?.click()}
                                    className="py-1.5 px-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    title="Resim Dosyası Seç"
                                  >
                                    <Upload className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                    <span>{badgeIconData ? 'Değiştir' : 'Yükle'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={handleBadgePasteFromClipboard}
                                    className="py-1.5 px-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-xs font-semibold text-blue-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    title="Panodaki görseli yapıştır (Ctrl+V)"
                                  >
                                    <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                                    <span>Yapıştır</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Sağ Sütun: Rozet Adı + Glow Renkleri (Gereksiz Boşluk Olmadan Doğal Aralık) */}
                          <div className="sm:col-span-8 space-y-3 flex flex-col justify-start">
                            {/* Rozet Adı */}
                            <div className="space-y-1.5">
                              <label className="text-[11px] font-semibold text-slate-300 block">
                                Rozet Adı:
                              </label>
                              <input
                                type="text"
                                value={badgeName}
                                onChange={(e) => {
                                  setBadgeName(e.target.value);
                                  if (badgeFormError) setBadgeFormError(null);
                                }}
                                placeholder="Örn: En İyi Metroidvania, Benim Favori Oyunum..."
                                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                                autoFocus
                              />
                            </div>

                            {/* Glow Rengi (Başlığın Hemen Altında, 2 Satır) */}
                            <div className="space-y-1.5">
                              <label className="text-[11px] font-semibold text-slate-300 block">
                                Glow Rengi:
                              </label>
                              <div className="grid grid-cols-4 gap-1.5">
                                {BADGE_GLOW_COLORS.map((col) => {
                                  const isSelected = badgeColor === col.id || badgeColor === col.hex;
                                  return (
                                    <button
                                      key={col.id}
                                      type="button"
                                      onClick={() => setBadgeColor(col.id)}
                                      className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                                        isSelected
                                          ? 'bg-white/15 border-white/40 text-white ring-2 ring-white/30 shadow-md'
                                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/10'
                                      }`}
                                    >
                                      <span className="shrink-0">{col.emoji}</span>
                                      <span className="text-[11px] truncate">{col.name}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Boyut Ölçeği (Optik Dengeleme Slider) */}
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                                  <span>Boyut Ölçeği:</span>
                                  <span className="text-amber-400 font-mono font-bold">
                                    %{Math.round(badgeScale * 100)}
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setBadgeScale(1.0)}
                                  disabled={badgeScale === 1.0}
                                  title="Varsayılana Sıfırla (%100)"
                                  className={`p-1 rounded-md transition-colors flex items-center justify-center ${
                                    badgeScale === 1.0
                                      ? 'text-slate-600 opacity-25 cursor-not-allowed'
                                      : 'text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer'
                                  }`}
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="text-[10px] text-slate-500 font-medium shrink-0">%100</span>
                                <input
                                  type="range"
                                  min="1"
                                  max="1.25"
                                  step="0.01"
                                  value={badgeScale}
                                  onChange={(e) => setBadgeScale(parseFloat(e.target.value))}
                                  className="w-full accent-amber-400 h-1.5 bg-neutral-800 rounded-lg cursor-pointer"
                                />
                                <span className="text-[10px] text-slate-500 font-medium shrink-0">%125</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Form Hatası */}
                        {badgeFormError && (
                          <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                            <span>{badgeFormError}</span>
                          </div>
                        )}

                        {/* Butonlar (Sağ Tarafta Hizalı) */}
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={resetBadgeForm}
                            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white text-xs font-semibold border border-white/10 transition-colors cursor-pointer"
                          >
                            Vazgeç
                          </button>

                          <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-blue-600/30"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{editingBadgeId ? 'Değişiklikleri Kaydet' : 'Rozeti Kaydet'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                  </div>

                {/* Yüzen Buton (FAB) Konumları ve Presetleri - UI'da geçici olarak gizlendi (silinmedi, ileride gerekirse tekrar açılabilir) */}
                {false && (
                  <>
                    {/* Altına bir çizgi */}
                    <hr className="border-white/10 my-1" />

                    {/* 2. Yüzen Buton (FAB) Konumları */}
                <div className="space-y-3">
                  <div>
                    <span className="text-sm font-bold text-slate-100 block">
                      Yüzen Buton (FAB) Konumları
                    </span>
                    <p className="text-xs text-slate-400 mt-0.5">
                      İstatistikler, Son Aktiviteler ve Yeni Kart Ekleme butonlarının konumlarını canlı ekranda veya presetlerle yönetin.
                    </p>
                  </div>

                  {/* Start Live Screen Edit Button (sade, şık, göz yormayan, başında ikon olmayan) */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onStartFabPositionEdit) {
                        onStartFabPositionEdit();
                      }
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 hover:text-white text-xs font-semibold border border-white/15 transition-all text-center cursor-pointer active:scale-[0.99]"
                  >
                    FAB Buton Konumlarını Canlı Ekranda Düzenle
                  </button>
                </div>

                {/* 3. Konum Presetleri */}
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-100">
                      Konum Presetleri
                    </span>
                  </div>

                  {/* Add New Profile / Preset Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newFabProfileName.trim();
                      if (!trimmed) return;
                      const currentPositions = normalizeFabPositions(viewSettings.fabPositions);
                      const existing =
                        viewSettings.fabProfiles && viewSettings.fabProfiles.length > 0
                          ? viewSettings.fabProfiles
                          : DEFAULT_FAB_PROFILES;
                      const isDuplicate = existing.some((p) => areFabPositionsEqual(p.positions, currentPositions));
                      if (isDuplicate) {
                        setFabProfileErrorMsg('Bu koordinatlara sahip bir preset zaten mevcut');
                        setTimeout(() => setFabProfileErrorMsg(null), 3500);
                        return;
                      }
                      const newProfile: FabPositionProfile = {
                        id: 'fab_prof_' + Date.now(),
                        name: trimmed,
                        positions: { ...currentPositions },
                        createdAt: Date.now(),
                      };
                      onUpdateViewSettings({
                        fabProfiles: [...existing, newProfile],
                      });
                      setNewFabProfileName('');
                      setFabProfileSuccessMsg(`"${trimmed}" preseti kaydedildi`);
                      setTimeout(() => setFabProfileSuccessMsg(null), 2500);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={newFabProfileName}
                      onChange={(e) => setNewFabProfileName(e.target.value)}
                      placeholder="Şu anki konumu adlandırıp kaydet..."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={!newFabProfileName.trim()}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 shrink-0 transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Kaydet</span>
                    </button>
                  </form>

                  {fabProfileErrorMsg && (
                    <div className="text-xs text-rose-400 font-medium flex items-center gap-1.5 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fabProfileErrorMsg}</span>
                    </div>
                  )}

                  {fabProfileSuccessMsg && (
                    <div className="text-xs text-emerald-400 font-medium">
                      {fabProfileSuccessMsg}
                    </div>
                  )}

                  {/* Unified Profiles & Preset Cards */}
                  <div className="space-y-2 pt-1">
                    {(() => {
                      const effectiveProfiles =
                        viewSettings.fabProfiles && viewSettings.fabProfiles.length > 0
                          ? viewSettings.fabProfiles
                          : DEFAULT_FAB_PROFILES;
                      return effectiveProfiles.map((p) => {
                        const cur = normalizeFabPositions(viewSettings.fabPositions);
                        const normP = normalizeFabPositions(p.positions);
                        const isCurrent = areFabPositionsEqual(cur, normP);
                        const isEditingThis = editingProfileId === p.id;

                        return (
                          <div
                            key={p.id}
                            className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 ${
                              isCurrent
                                ? 'bg-blue-600/15 border-blue-500/50 ring-1 ring-blue-500/30'
                                : 'bg-black/30 border-white/10 hover:border-white/20'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              {isEditingThis ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editingProfileName}
                                    onChange={(e) => setEditingProfileName(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        const trimmed = editingProfileName.trim();
                                        if (trimmed) {
                                          const updated = effectiveProfiles.map((item) =>
                                            item.id === p.id ? { ...item, name: trimmed } : item
                                          );
                                          onUpdateViewSettings({ fabProfiles: updated });
                                        }
                                        setEditingProfileId(null);
                                      }
                                      if (e.key === 'Escape') setEditingProfileId(null);
                                    }}
                                    autoFocus
                                    className="px-2 py-0.5 rounded bg-black/60 border border-blue-400 text-xs text-white focus:outline-none w-36"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const trimmed = editingProfileName.trim();
                                      if (trimmed) {
                                        const updated = effectiveProfiles.map((item) =>
                                          item.id === p.id ? { ...item, name: trimmed } : item
                                        );
                                        onUpdateViewSettings({ fabProfiles: updated });
                                      }
                                      setEditingProfileId(null);
                                    }}
                                    className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingProfileId(null)}
                                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-200 truncate">
                                    {p.name}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/30 text-blue-300 font-bold">
                                      Aktif
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Coordinates with icons */}
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-300 font-mono">
                                <span className="flex items-center gap-1" title="İstatistik Konumu">
                                  <BarChart3 className="w-3 h-3 text-blue-400" />
                                  <span>{normP.statistics.bottom}x{normP.statistics.side}px</span>
                                </span>
                                <span className="flex items-center gap-1" title="Son Aktivite Konumu">
                                  <History className="w-3 h-3 text-purple-400" />
                                  <span>{normP.recentActivity.bottom}x{normP.recentActivity.side}px</span>
                                </span>
                                <span className="flex items-center gap-1" title="AI Asistan Konumu">
                                  <Sparkles className="w-3 h-3 text-amber-400" />
                                  <span>{normP.aiAssistant.bottom}x{normP.aiAssistant.side}px</span>
                                </span>
                                <span className="flex items-center gap-1" title="Yeni Kart Ekle Konumu">
                                  <Plus className="w-3 h-3 text-emerald-400" />
                                  <span>{normP.addItem.bottom}x{normP.addItem.side}px</span>
                                </span>
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {/* Desktop View (Horizontal) */}
                              <div className="hidden sm:flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateViewSettings({
                                      fabPositions: normP,
                                    });
                                  }}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    isCurrent
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white'
                                  }`}
                                >
                                  Uygula
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProfileId(p.id);
                                    setEditingProfileName(p.name);
                                  }}
                                  title="Preset'i Yeniden Adlandır"
                                  className="p-1.5 text-slate-400 hover:text-blue-400 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const filtered = effectiveProfiles.filter((item) => item.id !== p.id);
                                    onUpdateViewSettings({ fabProfiles: filtered });
                                  }}
                                  title="Preset'i Sil"
                                  className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Mobile View (Trash top right, pencil below, Uygula pushed to the right) */}
                              <div className="flex sm:hidden items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateViewSettings({
                                      fabPositions: normP,
                                    });
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                    isCurrent
                                      ? 'bg-blue-600 text-white shadow-sm'
                                      : 'bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white'
                                  }`}
                                >
                                  Uygula
                                </button>
                                <div className="flex flex-col items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const filtered = effectiveProfiles.filter((item) => item.id !== p.id);
                                      onUpdateViewSettings({ fabProfiles: filtered });
                                    }}
                                    title="Preset'i Sil"
                                    className="p-1 text-slate-400 hover:text-red-400 rounded hover:bg-red-500/10 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingProfileId(p.id);
                                      setEditingProfileName(p.name);
                                    }}
                                    title="Preset'i Yeniden Adlandır"
                                    className="p-1 text-slate-400 hover:text-blue-400 rounded hover:bg-white/5 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: SHORTCUTS */}
            {activeTab === 'shortcuts' && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Medya Ana Sayfası</span>
                      <p className="text-xs text-slate-400">Nerede olursanız olun Medya Ana Sayfasına götürür</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      1
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Oyun Ana Sayfası</span>
                      <p className="text-xs text-slate-400">Nerede olursanız olun Oyun Ana Sayfasına götürür</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      2
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Kitap Ana Sayfası</span>
                      <p className="text-xs text-slate-400">Nerede olursanız olun Kitap Ana Sayfasına götürür</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      3
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">İzlenen & Takip Listesi</span>
                      <p className="text-xs text-slate-400">İzlenen & Takip Listesi vitrinini açar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      4
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Akıllı ESC / Ayarlar</span>
                      <p className="text-xs text-slate-400">Pencere açıksa kapatır; ekranda açık pencere yoksa doğrudan Ayarlar'ı açar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      ESC
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Yeni Yapım Ekle (FAB)</span>
                      <p className="text-xs text-slate-400">Yeni dizi, film, anime veya oyun ekleme penceresini açar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      W
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Tam Ekran Aç / Kapat</span>
                      <p className="text-xs text-slate-400">Uygulamayı tam ekrana geçirir veya tam ekrandan çıkar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      F
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                        <Keyboard className="w-3.5 h-3.5 text-neutral-400" />
                        Hızlı Kısayollar Penceresi
                      </span>
                      <p className="text-xs text-slate-400">Temel kısayolları listeleyen sade hızlı pencereyi açar veya kapatır</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      K
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                        <Type className="w-3.5 h-3.5 text-neutral-400" />
                        Kart Başlıklarını Aç / Kapat
                      </span>
                      <p className="text-xs text-slate-400">Kartların üzerindeki başlık yazılarını gösterir veya gizler</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      B
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-neutral-400" />
                        Arama Çubuğunu Aç & Odaklan
                      </span>
                      <p className="text-xs text-slate-400">Arama çubuğunu açar ve doğrudan yazmaya başlamak için imleci odaklar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      T
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Arama Önerisini Tamamla</span>
                      <p className="text-xs text-slate-400">Arama çubuğunda çıkan silik metin (Ghost Text) önerisini tek tuşla kabul eder</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      TAB
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Sıradakiler Modu (Aç / Kapa)</span>
                      <p className="text-xs text-slate-400">Yalnızca izlenecek, oynanacak veya okunacak sıradaki yapımları listeler</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      SPACE
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Yapımı Düzenle (Detay Penceresi)</span>
                      <p className="text-xs text-slate-400">Kart detay penceresi açıkken yapım düzenleme modunu açar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      SPACE
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Blur Önizle / Şeffaf Yap (Anki Editörü)</span>
                      <p className="text-xs text-slate-400">Anki afiş editöründeyken blur kutularını şeffaf ve görünür mod arasında değiştirir</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      SPACE
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Grid / Tier List Görünüm Değiştir</span>
                      <p className="text-xs text-slate-400">Aktif kategoride tier list açıksa görünümler arasında geçiş yapar</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      TAB
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">İstatistikler & Grafikler</span>
                      <p className="text-xs text-slate-400">Genel arşiv istatistikleri ve dağılım grafiklerini açar veya kapatır</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      Q
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100">Son Aktiviteler</span>
                      <p className="text-xs text-slate-400">Son eklenen ve güncellenen yapımların işlem günlüğünü açar veya kapatır</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      E
                    </kbd>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="space-y-0.5">
                      <span className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        Lore AI Asistan & Küratör
                      </span>
                      <p className="text-xs text-slate-400">Yapay zeka asistanını ve kişisel medya küratörünü açar veya kapatır</p>
                    </div>
                    <kbd className="px-3 py-1.5 rounded-lg bg-black/60 border border-white/20 text-slate-200 text-xs font-mono font-bold shadow-inner">
                      A
                    </kbd>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: STORAGE & FILE SYSTEM */}
            {activeTab === 'storage' && (
              <div className="space-y-5">
                {highlightConnectFolder && !dirHandle && (
                  <div
                    id="folder-required-banner"
                    className="p-3.5 sm:p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-start sm:items-center gap-3 animate-in fade-in zoom-in-95 duration-200 shadow-lg shadow-amber-500/10"
                  >
                    <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0">
                      <AlertCircle className="w-5 h-5 animate-pulse" />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-xs sm:text-sm font-bold text-amber-200">
                        İşlem yapabilmek için lütfen önce yerel arşiv klasörünüzü bağlayın
                      </h4>
                      <p className="text-[11px] sm:text-xs text-amber-300/80 mt-0.5">
                        Masaüstünde veri ekleme veya düzenleme yapabilmek için yerel arşiv klasörünüzün bağlı olması gerekmektedir.
                      </p>
                    </div>
                  </div>
                )}

                {/* 1. SEPARATE BOX: LOCAL FOLDER SYNC (hidden on phones without a folder: a connected device stops sending Anki progress) */}
                <div className={`${dirHandle ? '' : 'hidden md:block'} p-4 rounded-xl bg-white/5 border border-white/10 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <FolderSync className="w-4 h-4 text-blue-400" />
                      Yerel Klasör Senkronizasyonu
                    </span>
                    {dirHandle ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle className="w-3.5 h-3.5" /> Bağlı: {dirHandle.name}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                        <AlertCircle className="w-3.5 h-3.5" /> Klasör Bağlı Değil
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {dirHandle
                      ? `Verileriniz bilgisayarınızdaki "${dirHandle.name}" klasörüne anlık olarak JSON ve görseller halinde yazılıyor.`
                      : 'Bilgisayarınızdan bir klasör seçerek yapımlarınızın ve afişlerinizin doğrudan sabit diskinizde saklanmasını sağlayabilirsiniz.'}
                  </p>

                  <div className="flex gap-2 pt-1 flex-wrap">
                    {dirHandle ? (
                      <>
                        <button
                          id="clean-orphan-images-btn"
                          onClick={handleCleanOrphanImages}
                          disabled={cleaningImages}
                          className="py-2 px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="images/ klasöründeki kaydı silinmiş veya kullanılmayan eski afiş dosyalarını temizler"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          {cleaningImages ? 'Taranıyor & Temizleniyor...' : 'Öksüz Görselleri Temizle'}
                        </button>

                        <button
                          id="disconnect-dir-btn"
                          onClick={onDisconnectFolder}
                          className="py-2 px-3.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Klasör Bağlantısını Kes
                        </button>
                      </>
                    ) : (
                      <button
                        id="connect-dir-btn"
                        onClick={handleConnect}
                        disabled={connecting}
                        className={`py-2 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                          highlightConnectFolder
                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 ring-4 ring-amber-400/70 shadow-xl shadow-amber-500/50 animate-pulse font-bold scale-[1.03]'
                            : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30'
                        }`}
                      >
                        <FolderSync
                          className={`w-4 h-4 ${highlightConnectFolder ? 'animate-spin' : ''}`}
                          style={highlightConnectFolder ? { animationDuration: '3s' } : undefined}
                        />
                        {connecting ? 'Bağlanıyor...' : 'Klasör Seç & Bağla'}
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. SEPARATE BOX: DEDICATED BACKUP & RESTORE CENTER */}
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <h4 className="text-sm font-bold text-slate-100">
                        Yedekleme & Geri Yükleme Merkezi
                      </h4>
                    </div>
                  </div>

                  {/* Hidden Global Inputs for Restore */}
                  <input
                    type="file"
                    ref={zipFileInputRef}
                    onChange={handleUploadZip}
                    accept=".zip"
                    className="hidden"
                  />
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleUploadJson}
                    accept=".json"
                    className="hidden"
                  />

                  {/* 1. Klasör İçi Yedekleme (Backup Klasörü); needs a folder, so hidden on phones like the folder box */}
                  <div className={`${dirHandle ? '' : 'hidden md:block'} space-y-2`}>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                      <FolderArchive className="w-3.5 h-3.5 text-blue-400" />
                      <span>Sistem Yedekleme (<code className="text-blue-300 font-mono text-[11px]">Backup/</code>)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Action 1: Tam Sistem Yedeği Oluştur */}
                      <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col justify-between space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-300">
                            <HardDrive className="w-4 h-4 text-blue-400" />
                            <span>Tam Sistem Yedeği Oluştur</span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            <code className="text-blue-300">Backup/</code> içerisine tüm kütüphane zip'ini ve kategorilerin bağımsız Tier List yedeklerini içeren tek ana paketi kaydeder.
                          </p>
                        </div>

                        {dirHandle ? (
                          <button
                            id="take-full-backup-btn"
                            onClick={handleTakeFullBackup}
                            disabled={takingFullBackup}
                            className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-blue-600/30 transition-all cursor-pointer"
                          >
                            <HardDrive className="w-3.5 h-3.5" />
                            {takingFullBackup ? 'Yedek Oluşturuluyor...' : '📦 Tam Sistem Yedeği Oluştur'}
                          </button>
                        ) : (
                          <button
                            onClick={handleConnect}
                            className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <FolderSync className="w-3.5 h-3.5" />
                            Önce Klasör Bağlayın
                          </button>
                        )}
                      </div>

                      {/* Action 2: Geçmiş Yedekler Listesi & Geri Yükleme */}
                      <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col justify-between space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                            <History className="w-4 h-4 text-emerald-400" />
                            <span>Geçmiş Yedekten Geri Yükle</span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            <code className="text-emerald-300">Backup/</code> klasöründeki geçmiş tarihli yedeklerinizi görüntüleyin ve dilediğiniz güne geri dönün.
                          </p>
                        </div>

                        {dirHandle ? (
                          <button
                            id="open-backups-modal-btn"
                            onClick={handleOpenBackupsModal}
                            disabled={loadingBackups}
                            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            {loadingBackups ? 'Yedekler Aranıyor...' : 'Geçmiş Yedekler Listesi ▾'}
                          </button>
                        ) : (
                          <button
                            onClick={handleConnect}
                            className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <FolderSync className="w-3.5 h-3.5" />
                            Önce Klasör Bağlayın
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Dışa / İçe Aktarma */}
                  <div className={`space-y-2 ${dirHandle ? 'pt-2 border-t' : 'md:pt-2 md:border-t'} border-white/10`}>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                      <Download className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Dışa Aktar & İçe Aktar</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Action 3: ZIP İndir */}
                      <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col justify-between space-y-2">
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                            <FileArchive className="w-3.5 h-3.5 text-blue-400" />
                            <span>ZIP Paketi İndir (.zip)</span>
                          </span>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            Tüm kütüphaneyi, görselleri ve Tier List verilerini tek bir ZIP paketi olarak bilgisayara indirir.
                          </p>
                        </div>
                        <button
                          id="export-zip-btn"
                          onClick={handleExportZip}
                          disabled={exportingZip}
                          className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-blue-400" />
                          {exportingZip ? 'Paketleniyor...' : 'ZIP İndir (.zip)'}
                        </button>
                      </div>

                      {/* Action 4: Dışarıdan ZIP Yükle */}
                      <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 flex flex-col justify-between space-y-2">
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Dışarıdan ZIP Yükle (.zip)</span>
                          </span>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            Başka cihazdan veya diskten getirdiğiniz ZIP yedek paketini seçip uygulamaya yükler.
                          </p>
                        </div>
                        <button
                          id="upload-zip-direct-btn"
                          onClick={() => zipFileInputRef.current?.click()}
                          disabled={importingZip}
                          className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-emerald-400" />
                          {importingZip ? 'Yükleniyor...' : 'ZIP Dosyası Seç & Yükle'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Advanced Settings Toggle */}
                <div className="pt-2 border-t border-white/10">
                  <label className="flex items-center gap-2.5 text-xs text-slate-300 hover:text-white cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="advanced-storage-toggle"
                      checked={showAdvancedStorage}
                      onChange={(e) => setShowAdvancedStorage(e.target.checked)}
                      className="w-4 h-4 rounded border-white/20 bg-black/40 text-blue-500 focus:ring-blue-400/40"
                    />
                    <span className="font-semibold text-slate-200">Gelişmiş Seçenekleri Göster</span>
                  </label>
                </div>

                {/* Advanced Section: Gemini AI, GitHub Sync, Mobile HTML Export & Reset */}
                {showAdvancedStorage && (
                  <div className="space-y-4 pt-1 transition-all">
                    {/* 1. GEMINI AI INTEGRATION CARD */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/5 via-white/5 to-white/5 border border-amber-500/25 space-y-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 flex-wrap gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400">
                            <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                                Google Gemini AI Entegrasyonu
                              </h4>
                              <span className="text-[10px] font-semibold text-amber-300 font-mono bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
                                Free Tier (Gemini 3.8 Flash)
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Yapım eklerken veya düzenlerken başlık ve afişten otomatik bilgi tamamlama ve akıllı kıyaslama.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {geminiKey.trim() ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <Check className="w-3 h-3" /> Anahtar Tanımlı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              <AlertCircle className="w-3 h-3" /> Anahtar Girilmedi
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setShowGeminiHelp((prev) => !prev)}
                            className="py-1 px-2.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                            <span>Nasıl Alınır?</span>
                          </button>
                        </div>
                      </div>

                      {/* Help info accordion */}
                      {showGeminiHelp && (
                        <div className="p-3.5 rounded-xl bg-black/50 border border-amber-500/30 space-y-2 text-xs text-slate-300">
                          <div className="flex items-center justify-between text-amber-300 font-semibold">
                            <span className="flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                              Gemini API Anahtarı Nasıl Alınır? (Ücretsiz)
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowGeminiHelp(false)}
                              className="text-slate-400 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300/90 leading-relaxed pl-1">
                            <li>
                              Google hesabınızla{' '}
                              <a
                                href="https://aistudio.google.com/app/apikey"
                                target="_blank"
                                rel="noreferrer"
                                className="text-amber-400 underline hover:text-amber-300 inline-flex items-center gap-1 font-medium"
                              >
                                aistudio.google.com/app/apikey <ExternalLink className="w-3 h-3" />
                              </a>{' '}
                              sayfasını açın.
                            </li>
                            <li><strong>"Create API Key"</strong> (API Anahtarı Oluştur) butonuna tıklayın.</li>
                            <li>Oluşturulan anahtarı (genellikle <code>AQ...</code> veya <code>AIzaSy...</code> ile başlar) kopyalayıp aşağıdaki kutucuğa yapıştırın ve <strong>"Kaydet"</strong>e basın.</li>
                            <li>Anahtarınız güvenle sadece tarayıcınızda (yerel hafızada) saklanır; sunuculara veya üçüncü şahıslara iletilmez.</li>
                          </ol>
                        </div>
                      )}

                      {/* Input Box */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                            Gemini API Anahtarı
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            AQ... veya AIzaSy...
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            id="gemini-api-key-input"
                            type={showGeminiKey ? 'text' : 'password'}
                            value={geminiKey}
                            onChange={(e) => {
                              setGeminiKey(e.target.value);
                              setGeminiTestResult(null);
                            }}
                            placeholder="AQ... veya AIzaSy..."
                            className="w-full pl-3 pr-20 py-2.5 rounded-xl bg-black/40 border border-white/10 focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/40 text-xs text-white placeholder-slate-500 font-mono outline-none transition-colors"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {geminiKey && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGeminiKey('');
                                  setGeminiTestResult(null);
                                }}
                                className="text-slate-400 hover:text-slate-200 p-1 text-[11px] cursor-pointer"
                                title="Temizle"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowGeminiKey((p) => !p)}
                              className="text-slate-400 hover:text-white p-1 text-[11px] cursor-pointer"
                              title={showGeminiKey ? 'Gizle' : 'Göster'}
                            >
                              {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Test Result Message */}
                      {geminiTestResult && (
                        <div
                          className={`p-3 rounded-xl text-xs flex items-start gap-2.5 transition-all ${
                            geminiTestResult.success
                              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-200'
                              : 'bg-red-500/15 border border-red-500/30 text-red-200'
                          }`}
                        >
                          {geminiTestResult.success ? (
                            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div className="flex-1 text-[11px] leading-relaxed">
                            {geminiTestResult.message}
                          </div>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex flex-wrap gap-2 pt-1 items-center">
                        <button
                          id="save-gemini-key-btn"
                          type="button"
                          onClick={handleSaveGeminiKey}
                          className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Kaydet</span>
                        </button>

                        <button
                          id="test-gemini-key-btn"
                          type="button"
                          onClick={handleTestGeminiConnection}
                          disabled={testingGemini || !geminiKey.trim()}
                          className="py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Sparkles className={`w-3.5 h-3.5 text-amber-400 ${testingGemini ? 'animate-spin' : ''}`} />
                          <span>{testingGemini ? 'Bağlantı Test Ediliyor...' : 'Bağlantıyı Test Et'}</span>
                        </button>

                        {getGeminiApiKey() && (
                          <button
                            id="clear-gemini-key-btn"
                            type="button"
                            onClick={handleClearGeminiKey}
                            title="Gemini API Anahtarını Kaldır"
                            className="py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Anahtarı Kaldır</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2. GÖRSEL & AFİŞ SAĞLAYICILARI (TMDB & ASİSTAN ŞARTNAMESİ) */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-500/5 via-white/5 to-white/5 border border-indigo-500/25 space-y-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 flex-wrap gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
                            <ImageIcon className="w-4 h-4 text-indigo-400" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                                Görsel & Afiş Sağlayıcıları
                              </h4>
                              <span className="text-[10px] font-semibold text-indigo-300 font-mono bg-indigo-500/15 px-2 py-0.5 rounded border border-indigo-500/30">
                                TMDB (The Movie Database)
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Asistan önerilerinde gerçek dikey afişler ve 3'lü sahne/atmosfer galerisi için resmi sağlayıcı.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!assistantImagesEnabled ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-400 border border-slate-500/30">
                              Görseller Kapalı
                            </span>
                          ) : tmdbKey.trim() ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <Check className="w-3 h-3" /> Anahtar Tanımlı
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              <AlertCircle className="w-3 h-3" /> Anahtar Girilmedi
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setShowTmdbHelp((prev) => !prev)}
                            className="py-1 px-2.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                            <span>Nasıl Alınır?</span>
                          </button>
                        </div>
                      </div>

                      {/* Enable/Disable Assistant Images Toggle Switch */}
                      <div className="flex items-center justify-between p-3 rounded-xl bg-black/30 border border-white/10">
                        <div className="space-y-0.5 pr-3">
                          <div className="text-xs font-semibold text-slate-200">
                            Asistan Görsellerini Etkinleştir
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Kapalıyken görsel çekilmez, salt metin ve yer tutucular kullanılır.
                          </div>
                        </div>
                        <button
                          id="toggle-assistant-images-btn"
                          type="button"
                          onClick={() => handleToggleAssistantImages(!assistantImagesEnabled)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            assistantImagesEnabled ? 'bg-indigo-600' : 'bg-slate-700'
                          }`}
                          title={assistantImagesEnabled ? 'Görselleri Kapat' : 'Görselleri Aç'}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              assistantImagesEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Help info accordion */}
                      {showTmdbHelp && (
                        <div className="p-3.5 rounded-xl bg-black/50 border border-indigo-500/30 space-y-2 text-xs text-slate-300">
                          <div className="flex items-center justify-between text-indigo-300 font-semibold">
                            <span className="flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                              TMDB API Anahtarı Nasıl Alınır? (Ücretsiz)
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowTmdbHelp(false)}
                              className="text-slate-400 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-slate-300/90 leading-relaxed pl-1">
                            <li>
                              <a
                                href="https://www.themoviedb.org/signup"
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-400 underline hover:text-indigo-300 inline-flex items-center gap-1 font-medium"
                              >
                                themoviedb.org <ExternalLink className="w-3 h-3" />
                              </a>{' '}
                              üzerinden ücretsiz bir hesap oluşturun veya giriş yapın.
                            </li>
                            <li>
                              Hesap Ayarları &gt;{' '}
                              <a
                                href="https://www.themoviedb.org/settings/api"
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-400 underline hover:text-indigo-300 inline-flex items-center gap-1 font-medium"
                              >
                                API <ExternalLink className="w-3 h-3" />
                              </a>{' '}
                              bölümüne gidin.
                            </li>
                            <li>
                              <strong>"Developer" (Geliştirici)</strong> seçeneği ile ücretsiz anahtar başvurusu yapın (Kişisel arşivleme).
                            </li>
                            <li>
                              İster kısa <strong>API Key (v3)</strong> (~32 karakter), ister uzun <strong>API Read Access Token (v4)</strong> (<code>eyJ...</code>) kopyalayın. Sistem ikisini de otomatik tanır.
                            </li>
                            <li>
                              Kopyaladığınız anahtarı aşağıdaki kutucuğa yapıştırıp <strong>"Bağlantıyı Test Et"</strong>e ve ardından <strong>"Kaydet"</strong>e basın.
                            </li>
                            <li className="text-slate-400 text-[10px]">
                              🔒 Anahtarınız yalnızca bu tarayıcının yerel hafızasında saklanır; GitHub senkronizasyonuna veya dışa aktarılan dosyalara asla sızmaz.
                            </li>
                          </ol>
                        </div>
                      )}

                      {/* Medya (Film/Dizi/Anime) TMDB Key Input */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                            Medya (Film / Dizi / Anime) — TMDB API Anahtarı veya Jetonu
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            v3 Key veya v4 Token (eyJ...)
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            id="tmdb-api-key-input"
                            type={showTmdbKey ? 'text' : 'password'}
                            value={tmdbKey}
                            onChange={(e) => {
                              setTmdbKey(e.target.value);
                              setTmdbTestResult(null);
                            }}
                            placeholder="32 karakterlik v3 anahtarı veya eyJ... ile başlayan v4 jetonu"
                            className="w-full pl-3 pr-20 py-2.5 rounded-xl bg-black/40 border border-white/10 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/40 text-xs text-white placeholder-slate-500 font-mono outline-none transition-colors"
                          />
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {tmdbKey && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTmdbKey('');
                                  setTmdbTestResult(null);
                                }}
                                className="text-slate-400 hover:text-slate-200 p-1 text-[11px] cursor-pointer"
                                title="Temizle"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowTmdbKey((p) => !p)}
                              className="text-slate-400 hover:text-white p-1 text-[11px] cursor-pointer"
                              title={showTmdbKey ? 'Gizle' : 'Göster'}
                            >
                              {showTmdbKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                        {tmdbKey.trim() && (
                          <div className="text-[10px] text-indigo-300/80 font-mono flex items-center gap-1 pl-1">
                            <span>Format:</span>
                            <span className="font-semibold text-indigo-200">
                              {isTmdbReadAccessToken(tmdbKey)
                                ? 'v4 Read Access Token (Bearer Header)'
                                : 'v3 API Key (URL Param)'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Test Result Message */}
                      {tmdbTestResult && (
                        <div
                          className={`p-3 rounded-xl text-xs flex items-start gap-2.5 transition-all ${
                            tmdbTestResult.success
                              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-200'
                              : 'bg-red-500/15 border border-red-500/30 text-red-200'
                          }`}
                        >
                          {tmdbTestResult.success ? (
                            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div className="flex-1 text-[11px] leading-relaxed">
                            {tmdbTestResult.message}
                          </div>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex flex-wrap gap-2 pt-1 items-center">
                        <button
                          id="save-tmdb-key-btn"
                          type="button"
                          onClick={handleSaveTmdbKey}
                          className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>Kaydet</span>
                        </button>

                        <button
                          id="test-tmdb-key-btn"
                          type="button"
                          onClick={handleTestTmdbConnection}
                          disabled={testingTmdb || !tmdbKey.trim()}
                          className="py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Sparkles className={`w-3.5 h-3.5 text-indigo-400 ${testingTmdb ? 'animate-spin' : ''}`} />
                          <span>{testingTmdb ? 'Bağlantı Test Ediliyor...' : 'Bağlantıyı Test Et'}</span>
                        </button>

                        {getTmdbApiKey() && (
                          <button
                            id="clear-tmdb-key-btn"
                            type="button"
                            onClick={handleClearTmdbKey}
                            title="TMDB API Anahtarını Kaldır"
                            className="py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Anahtarı Kaldır</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* GITHUB ONE-WAY SYNC (PC ➔ GitHub ➔ Mobil) */}
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-4">
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
                            <GitBranch className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-100">
                                GitHub Senkronizasyonu
                              </h4>
                              <span className="text-[10px] font-semibold text-slate-400 font-mono hidden sm:inline">
                                (PC ➔ GitHub ➔ Mobil)
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Tek yönlü bulut köprüsü: PC yazar, GitHub saklar, Mobil okur.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {ghOwner && ghRepo && ghToken ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <Check className="w-3 h-3" /> Hazır
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Yapılandırma Gerekli
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setShowGhHelp(true)}
                            className="py-1 px-2.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-300 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
                            <span>Nasıl Kurulur?</span>
                          </button>
                        </div>
                      </div>

                      {/* Configuration Form */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Repo field */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                            <span>GitHub Deposu (Kullanıcı/Depo)</span>
                            <span className="text-[10px] text-slate-500 font-normal">Örn: kullanici/lore-arsiv</span>
                          </label>
                          <input
                            id="gh-repo-input"
                            type="text"
                            value={ghRepo}
                            onChange={(e) => setGhRepo(e.target.value)}
                            placeholder="kullanici/depo-adi"
                            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-blue-500 text-xs text-white placeholder-slate-500 font-mono outline-none transition-colors"
                          />
                        </div>

                        {/* Token field */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                            <span>Personal Access Token (PAT)</span>
                            <span className="text-[10px] text-slate-500 font-normal">repo yetkili token</span>
                          </label>
                          <div className="relative">
                            <input
                              id="gh-token-input"
                              type={showGhToken ? 'text' : 'password'}
                              value={ghToken}
                              onChange={(e) => setGhToken(e.target.value)}
                              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                              className="w-full pl-3 pr-9 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-blue-500 text-xs text-white placeholder-slate-500 font-mono outline-none transition-colors"
                            />
                            <button
                              type="button"
                              onClick={() => setShowGhToken((p) => !p)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 text-[11px] cursor-pointer"
                              title={showGhToken ? 'Gizle' : 'Göster'}
                            >
                              {showGhToken ? 'Gizle' : 'Göster'}
                            </button>
                          </div>
                        </div>

                        {/* Branch (optional advanced) */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">
                            Dal (Branch)
                          </label>
                          <input
                            id="gh-branch-input"
                            type="text"
                            value={ghBranch}
                            onChange={(e) => setGhBranch(e.target.value)}
                            placeholder="main"
                            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-blue-500 text-xs text-white font-mono outline-none transition-colors"
                          />
                        </div>

                        {/* File Path */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">
                            Depodaki JSON Dosya Adı
                          </label>
                          <input
                            id="gh-filepath-input"
                            type="text"
                            value={ghFilePath}
                            onChange={(e) => setGhFilePath(e.target.value)}
                            placeholder="yapim-arsivim-data.json"
                            className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 focus:border-blue-500 text-xs text-white font-mono outline-none transition-colors"
                          />
                        </div>
                      </div>

                      {/* Test Result Message Box */}
                      {ghTestResult && (
                        <div
                          className={`p-3 rounded-xl border text-xs flex items-start gap-2 animate-in fade-in duration-150 ${
                            ghTestResult.success
                              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                              : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                          }`}
                        >
                          <div className="mt-0.5 shrink-0">
                            {ghTestResult.success ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-rose-400" />
                            )}
                          </div>
                          <div className="space-y-0.5">
                            <span className="font-bold">
                              {ghTestResult.success ? 'Bağlantı Başarılı!' : 'Bağlantı Hatası'}
                            </span>
                            <p className="text-[11px] opacity-90 leading-relaxed">
                              {ghTestResult.message}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        <button
                          id="save-gh-config-btn"
                          type="button"
                          onClick={handleSaveGhConfig}
                          className="py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-blue-600/30 transition-all cursor-pointer active:scale-95"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Ayarları Kaydet</span>
                        </button>

                        <button
                          id="test-gh-config-btn"
                          type="button"
                          onClick={handleTestGhConnection}
                          disabled={testingGh || !ghRepo || !ghToken}
                          className="py-2 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <FolderSync className={`w-3.5 h-3.5 ${testingGh ? 'animate-spin' : ''}`} />
                          <span>{testingGh ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}</span>
                        </button>

                        {/* Manuel Push / Pull butonları kullanıcı isteğiyle geçici olarak gizlendi (istendiğinde geri açılabilir) */}
                        {/*
                        {onTriggerPcSync && (
                          <button
                            id="manual-push-gh-btn"
                            type="button"
                            onClick={async () => {
                              setGhActionLoading(true);
                              try {
                                await onTriggerPcSync();
                              } finally {
                                setGhActionLoading(false);
                              }
                            }}
                            disabled={ghActionLoading || !ghRepo || !ghToken}
                            className="py-2 px-3.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
                          >
                            <Upload className="w-3.5 h-3.5 text-rose-400" />
                            <span>PC ➔ GitHub'a Gönder</span>
                          </button>
                        )}

                        {onTriggerMobileSync && (
                          <button
                            id="manual-pull-gh-btn"
                            type="button"
                            onClick={async () => {
                              setGhActionLoading(true);
                              try {
                                await onTriggerMobileSync();
                              } finally {
                                setGhActionLoading(false);
                              }
                            }}
                            disabled={ghActionLoading || !ghRepo}
                            className="py-2 px-3.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>GitHub'dan Güncelle (Çek)</span>
                          </button>
                        )}
                        */}
                      </div>
                    </div>

                    {/* Hata Kaydı Dışa Aktarma (yalnızca telefonda; PC'de kayıt klasöre yazılır) */}
                    {!hasLogFolder() && (
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                        <div className="flex items-center gap-2">
                          <FileArchive className="w-4 h-4 text-slate-300" />
                          <h4 className="text-sm font-semibold text-slate-100">Hata Kaydı</h4>
                        </div>
                        <button
                          id="export-error-log-btn"
                          type="button"
                          onClick={() => {
                            void exportErrorLog();
                          }}
                          className="py-2 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          Hata Kaydını Dışa Aktar
                        </button>
                      </div>
                    )}

                    <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-emerald-400" />
                        <h4 className="text-sm font-semibold text-slate-100">
                          Mobil / Telefon Görünümü HTML Çıktısı
                        </h4>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Tüm arşivinizi, afişlerin gömülü olduğu tek bir bağımsız <code className="text-emerald-300">arsiv_mobil.html</code> dosyası olarak indirebilir, telefonunuza atıp internetsiz açabilirsiniz.
                      </p>
                      <button
                        id="download-phone-html-btn"
                        onClick={() => downloadPhoneHtml(appData)}
                        className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        arsiv_mobil.html İndir
                      </button>
                    </div>

                    {/* Anki Virtual Time Simulator / Test Mode Switch */}
                    <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-blue-400" />
                          <h4 className="text-sm font-semibold text-blue-300">
                            Anki Zaman Simülatörü (Test Modu)
                          </h4>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(viewSettings.showAnkiSimulator)}
                            onChange={(e) => {
                              onUpdateViewSettings({ showAnkiSimulator: e.target.checked });
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Anki Deste Hub penceresinde sanal zaman çubuğunu (+10 Dk, +1 Gün, +3 Gün) gösterir. Kartların öğrenme ve tekrar sürelerini, gün sonu vadelerini test etmek için kullanılır. Varsayılan olarak kapalıdır.
                      </p>
                    </div>

                    {/* Anki Flashcard Progress Reset */}
                    <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
                          <Layers className="w-4 h-4 text-amber-400" />
                          <span>Tüm Anki İlerlemesini Sıfırla</span>
                        </h4>
                        <span className="text-[11px] font-mono text-amber-200/70 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                          {appData.items.filter((it) => it.anki).length} Aktif Kart
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Tüm yapımlardaki Anki çalışma ve öğrenme geçmişini (FSRS kart verilerini) sıfırlayarak kartları ilk günkü haline döndürür. Eserlerinizin afişleri ve hazırladığınız blur kutuları <strong className="text-slate-200">asla silinmez</strong>.
                      </p>
                      <button
                        id="reset-all-anki-btn"
                        type="button"
                        onClick={() => {
                          setDialogOptions({
                            type: 'confirm',
                            title: 'Tüm Anki Geçmişini Sıfırla',
                            message:
                              'DİKKAT: Kütüphanenizdeki tüm yapımların Anki çalışma kayıtları ve öğrenme vadeleri sıfırlanacaktır. Afişleriniz ve blur kutularınız korunur. Devam etmek istediğinize emin misiniz?',
                            isDestructive: true,
                            confirmText: 'Anki İlerlemesini Sıfırla',
                            cancelText: 'Vazgeç',
                            onConfirm: () => {
                              const now = new Date();
                              const updatedItems = (appData.items || []).map((it) => {
                                if (it.anki) {
                                  return {
                                    ...it,
                                    ankiCard: initAnkiCard(now),
                                  };
                                }
                                return it;
                              });
                              onReplaceAllData({
                                ...appData,
                                items: updatedItems,
                                lastUpdated: new Date().toISOString(),
                              });
                              setDialogOptions({
                                type: 'alert',
                                title: 'Anki Sıfırlandı',
                                message: 'Tüm yapımların Anki çalışma geçmişi başarıyla sıfırlandı.',
                              });
                            },
                          });
                        }}
                        className="py-2 px-4 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                        <span>Tüm Anki Geçmişini Sıfırla</span>
                      </button>
                    </div>

                    {/* Reset All Archive */}
                    <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20 space-y-3">
                      <h4 className="text-sm font-semibold text-red-300 flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-red-400" />
                        Tüm Arşivi Sıfırla / Temizle
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Tüm yapımları, eklenen afişleri ve geçmiş kayıtları tamamen temizler; uygulamayı boş başlangıç durumuna getirir.
                      </p>
                      <button
                        id="reset-all-data-btn"
                        onClick={() => {
                          setDialogOptions({
                            type: 'confirm',
                            title: 'Tüm Arşivi Sıfırla',
                            message:
                              'DİKKAT: Tüm yapımlar ve kayıtlı veriler kalıcı olarak silinecek ve arşiv tamamen sıfırlanacaktır. Bu işlem geri alınamaz. Devam etmek istediğinize emin misiniz?',
                            isDestructive: true,
                            confirmText: 'Her Şeyi Sıfırla',
                            onConfirm: () => {
                              onReplaceAllData({
                                ...appData,
                                items: [],
                                lastUpdated: new Date().toISOString(),
                              });
                              setDialogOptions({
                                type: 'alert',
                                title: 'Arşiv Sıfırlandı',
                                message: 'Arşiv başarıyla sıfırlandı.',
                              });
                            },
                          });
                        }}
                        className="py-2 px-4 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/40 text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Tüm Arşivi Sıfırla / Temizle
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Backups List Modal */}
      {isBackupsModalOpen && (
        <div
          id="folder-backups-modal-overlay"
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150"
          onClick={() => !restoringBackup && setIsBackupsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#13161f] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 px-5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    Geçmiş Yedekler (Backup Listesi)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Bağlı klasörünüzdeki <code className="text-emerald-300 font-mono">Backup/</code> dizininde bulunan tüm kayıtlı yedekler
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBackupsModalOpen(false)}
                disabled={restoringBackup}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1 custom-scrollbar">
              {loadingBackups ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-2.5 text-slate-400">
                  <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">Backup klasörü taranıyor...</span>
                </div>
              ) : folderBackups.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl bg-black/30 border border-white/10 space-y-3">
                  <div className="w-10 h-10 mx-auto rounded-full bg-white/5 flex items-center justify-center text-slate-400">
                    <FolderArchive className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-xs font-semibold text-slate-200">
                      Henüz Kayıtlı Yedek Bulunamadı
                    </h4>
                    <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                      Bağlı klasörünüzde henüz bir yedek bulunmuyor. Dilerseniz hemen yeni bir tam yedek alabilirsiniz.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setIsBackupsModalOpen(false);
                      await handleTakeFullBackup();
                    }}
                    className="py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-blue-600/30 transition-all cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Şimdi İlk Yedeği Al
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-[11px] text-slate-400 font-medium px-1 flex items-center justify-between">
                    <span>Bulunan Yedekler ({folderBackups.length})</span>
                    <span className="text-[10px] text-slate-500">Yeniden eskiye sıralı</span>
                  </div>

                  {folderBackups.map((backup, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/10 hover:border-emerald-500/40 flex items-center justify-between gap-3 transition-all group"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-100 truncate">
                            {backup.dateFormatted}
                          </span>
                          {idx === 0 && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              En Son Yedek
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono truncate">
                          <span className="text-slate-500">📁 {backup.folderName}/</span>
                          <span className="text-blue-300 truncate">{backup.zipFileName}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRestoreBackup(backup)}
                        disabled={restoringBackup}
                        className="py-2 px-3.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer shadow-sm active:scale-95"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Geri Yükle
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 px-5 border-t border-white/10 bg-white/[0.02] flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Geri yükleme yapıldığında tüm kütüphane ve Tier List'ler seçilen tarihe döner.
              </span>
              <button
                type="button"
                onClick={() => setIsBackupsModalOpen(false)}
                disabled={restoringBackup}
                className="py-1.5 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Blocking Loading Overlay for Backup Creation (Zip Export or Full Folder Backup) */}
      {(takingFullBackup || exportingZip) && typeof document !== 'undefined' && createPortal(
        <div
          id="backup-creating-overlay"
          className="fixed inset-0 z-[999999] bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none pointer-events-auto cursor-wait animate-in fade-in duration-200"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div className="relative flex items-center justify-center mb-5">
            <div className="absolute w-24 h-24 rounded-full border-2 border-blue-500/20 animate-ping opacity-75" />
            <div className="w-20 h-20 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shadow-[0_0_50px_rgba(59,130,246,0.3)]">
              <div className="w-10 h-10 border-[3px] border-blue-400 border-t-transparent rounded-full animate-spin" />
            </div>
          </div>

          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight drop-shadow-md mb-2">
            Yedek Paketi Hazırlanıyor...
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 max-w-sm mx-auto leading-relaxed">
            Yedek paketi hazırlanıyor, lütfen bekleyin... Kütüphane verileri, afişler ve Tier List dizilimleri paketleniyor.
          </p>

          <div className="mt-5 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] text-blue-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            <span>İşlem tamamlanana kadar lütfen pencereyi kapatmayınız</span>
          </div>
        </div>,
        document.body
      )}

      {/* Full-Screen Blocking Loading Overlay for Backup Restoration */}
      {(restoringBackup || importingZip) && typeof document !== 'undefined' && createPortal(
        <div
          id="backup-restoring-overlay"
          className="fixed inset-0 z-[999999] bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center select-none pointer-events-auto cursor-wait animate-in fade-in duration-200"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div className="relative flex items-center justify-center mb-5">
            <div className="absolute w-24 h-24 rounded-full border-2 border-emerald-500/20 animate-ping opacity-75" />
            <div className="w-20 h-20 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_50px_rgba(16,185,129,0.3)]">
              <div className="w-10 h-10 border-[3px] border-emerald-400 border-t-transparent rounded-full animate-spin" />
            </div>
          </div>

          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight drop-shadow-md mb-2">
            Yedek Geri Yükleniyor...
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 max-w-sm mx-auto leading-relaxed">
            Lütfen bekleyiniz, arşiv verileri, afişler ve Tier List dizilimleri yükleniyor...
          </p>

          <div className="mt-5 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] text-emerald-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>İşlem tamamlanana kadar lütfen pencereyi kapatmayınız</span>
          </div>
        </div>,
        document.body
      )}

      {/* Easter Egg / Secret Protocol Informational Modal (PC only trigger) */}
      {showSecretModal && typeof document !== 'undefined' && createPortal(
        <div
          id="secret-protocol-modal"
          className="fixed inset-0 z-[999999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setShowSecretModal(false)}
        >
          <div
            className="relative w-full max-w-lg bg-[#0e111a] border border-white/20 rounded-2xl shadow-2xl p-5 sm:p-6 text-slate-200 overflow-hidden flex flex-col space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white tracking-wide">
                    Gizli Mod Protokolü & İpuçları
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Özel arşiv gizleme mekanizması kullanım kılavuzu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSecretModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body Info Items */}
            <div className="space-y-3.5 text-xs text-slate-300 leading-relaxed max-h-[60vh] overflow-y-auto pr-1">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-400" />
                  1. Kart Gizleme (Çöp Kutusu)
                </div>
                <p>
                  Kart detay penceresinde sağ üstteki <strong className="text-white">Çöp Kutusu</strong> ikonuna kesintisiz <strong className="text-amber-300">3 saniye</strong> basılı tutulduğunda o kart için gizleme durumu aktif/pasif olur.
                </p>
                <p className="text-[11px] text-slate-400">
                  • <strong className="text-slate-200">Görsel İpucu:</strong> Gizleme aktif olan kartta çöp kutusunun içindeki 2 dikey çizginin boyutu daha kısa ve zarif bir görünüme geçer. Değişikliğin kaydedilmesi için "Kaydet" butonuna basılmalıdır.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  2. Genel Gizleme Modu (Ayarlar ⚙)
                </div>
                <p>
                  Üst bardaki en sağdaki <strong className="text-white">Ayarlar (⚙)</strong> ikonuna kesintisiz <strong className="text-amber-300">2 saniye</strong> basılı tutulduğunda gizleme modu açılır veya kapanır. Kullanıcıya hiçbir uyarı mesajı verilmez.
                </p>
                <p className="text-[11px] text-slate-400">
                  • <strong className="text-slate-200">Kalıcı Hafıza:</strong> Gizleme modunu bir kez açtığınızda veya kapattığınızda sistem tercihinizi tarayıcıda hatırlar (sayfa yenilense de durumunuz korunur).
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-purple-400" />
                  3. Gizli Mod Durum Göstergesi (Sol Alttaki Saat)
                </div>
                <p>
                  Sol altta yer alan <strong className="text-white">Son Aktiviteler</strong> butonunun ikonuna bakarak mod anlaşılır:
                </p>
                <p className="text-[11px] text-slate-300">
                  • <strong className="text-emerald-400">Dairesel Oklu Saat (History - Orijinal):</strong> Gizleme modu aktif (kartlar gizli, güvende).<br />
                  • <strong className="text-amber-400">Yatayda Aynalanmış Saat (History - Flip):</strong> Gizleme modu kapalı (gizlenen kartlar görünür durumda).
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  4. Yalnızca Gizlileri Listeleme (Filtreler İkonu)
                </div>
                <p>
                  Filtreler penceresinin sol üstündeki ayar ikonuna (<strong className="text-white">SlidersHorizontal</strong>) <strong className="text-amber-300">3 saniye</strong> basılı tutulursa kütüphanede yalnızca gizlenen kartlar listelenir.
                </p>
                <p className="text-[11px] text-slate-400">
                  • <strong className="text-rose-400 font-semibold">Gizleme Modu Koruması:</strong> Gizleme modu aktifken bu filtre tamamen kilitlidir (çalışmaz ve sıfırla seçeneği çıkarmaz). Yalnızca gizleme modu kapatıldığında devreye girer; gizleme modu tekrar açılırsa bu filtre otomatik temizlenir.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  5. Mobil Hızlı ZIP Yükleme (Görünüm 👁)
                </div>
                <p>
                  Mobilde üst bardaki <strong className="text-white">Görünüm (👁)</strong> ikonuna kesintisiz <strong className="text-amber-300">1 saniye</strong> basılı tutulduğunda dosya seçici açılarak doğrudan <strong className="text-white">.zip</strong> arşiv yedeği yükleme işlemi başlatılır.
                </p>
                <p className="text-[11px] text-slate-400">
                  • <strong className="text-slate-200">Sadece Mobil:</strong> Bu pratik kısayol yalnızca mobil ve dokunmatik cihazlarda aktiftir.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-2 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSecretModal(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs transition-colors cursor-pointer"
              >
                Anladım, Kapat
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* GitHub Senkronizasyonu "Nasıl Kurulur?" Rehberi Modalı */}
      {showGhHelp && createPortal(
        <div
          id="gh-help-modal-overlay"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
          onClick={() => setShowGhHelp(false)}
        >
          <div
            id="gh-help-modal-container"
            className="bg-neutral-900 border border-white/10 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-neutral-900/90 sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    GitHub Senkronizasyonu Nasıl Kurulur?
                  </h3>
                  <p className="text-xs text-slate-400">
                    Sadece bir defa yapacağınız 3 kolay adımda kurulum rehberi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGhHelp(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-200 leading-relaxed custom-scrollbar">
              {/* Step 1 */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                    1
                  </span>
                  <h4 className="font-bold text-white text-sm">
                    GitHub Deposu (Repository) Açma
                  </h4>
                </div>
                <div className="space-y-1.5 pl-8 text-slate-300 text-xs">
                  <p>• GitHub.com adresine gidip hesabınıza giriş yapın.</p>
                  <p>• Sağ üstteki <strong className="text-white font-semibold">+</strong> ikonuna tıklayıp <strong className="text-blue-300">"New repository"</strong> seçin.</p>
                  <p>• <strong className="text-white font-semibold">Repository name:</strong> Kısmına örneğin <code className="px-1.5 py-0.5 rounded bg-black/50 text-blue-300 font-mono">arsivim</code> veya <code className="px-1.5 py-0.5 rounded bg-black/50 text-blue-300 font-mono">lore-arsivim</code> yazın.</p>
                  <p>• Gizlilik seçeneğini <strong className="text-white font-semibold">Private</strong> (yalnızca siz görün) veya <strong className="text-white font-semibold">Public</strong> yapabilirsiniz (ikisi de sorunsuz çalışır).</p>
                  <p>• Sayfanın altındaki yeşil <strong className="text-emerald-300">"Create repository"</strong> butonuna basın. Deponuz hazır!</p>
                </div>
              </div>

              {/* Step 2 */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                    2
                  </span>
                  <h4 className="font-bold text-white text-sm">
                    Erişim Şifresi (Personal Access Token) Alma
                  </h4>
                </div>
                <div className="space-y-1.5 pl-8 text-slate-300 text-xs">
                  <p>• GitHub sayfasının en sağ üstündeki <strong className="text-white font-semibold">Profil resminize</strong> tıklayın ➔ <strong className="text-blue-300">Settings</strong> (Ayarlar) seçeneğine tıklayın.</p>
                  <p>• Açılan sayfanın en sol altındaki menüden <strong className="text-blue-300">"Developer Settings"</strong> linkine tıklayın.</p>
                  <p>• Sol menüden sırasıyla <strong className="text-white font-semibold">Personal access tokens</strong> ➔ <strong className="text-blue-300">Tokens (classic)</strong> yoluna tıklayın.</p>
                  <p>• Sağ üstteki <strong className="text-white font-semibold">"Generate new token"</strong> açılır kutusundan <strong className="text-blue-300">"Generate new token (classic)"</strong> seçeneğine tıklayın (güvenlik için parolanızı sorabilir).</p>
                  <p>• <strong className="text-white font-semibold">Note (Açıklama):</strong> Kutusuna <code className="px-1.5 py-0.5 rounded bg-black/50 text-blue-300 font-mono">arsiv-sync</code> yazın.</p>
                  <p>• <strong className="text-white font-semibold">Expiration (Süre):</strong> <code className="px-1.5 py-0.5 rounded bg-black/50 text-slate-200">No expiration</code> (süresiz) seçebilirsiniz.</p>
                  <p>• <strong className="text-white font-semibold">Yetkiler (Select scopes):</strong> Yalnızca en üstteki <code className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">repo</code> kutucuğunu işaretleyin (başka hiçbir kutucuğa dokunmanıza gerek yoktur).</p>
                  <p>• Sayfanın en altına inip yeşil <strong className="text-emerald-300">"Generate token"</strong> butonuna basın.</p>
                  <div className="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-amber-300">
                      ⚠️ Çok Önemli Not (Token Kodu):
                    </p>
                    <p>
                      Ekranda yeşil arka planla <code className="font-mono text-white font-bold">ghp_...</code> ile başlayan uzun bir şifre kodu çıkacaktır. Yanındaki kopyala butonuna basıp kopyalayın ve kendi not defterinize de kaydedin. Sayfayı kapatıp yenilerseniz GitHub güvenlik gereği bu kodu bir daha asla göstermez!
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs">
                    3
                  </span>
                  <h4 className="font-bold text-white text-sm">
                    Bilgileri Uygulamaya Tanımlama
                  </h4>
                </div>
                <div className="space-y-3 pl-8 text-slate-300 text-xs">
                  <div className="p-3 rounded-lg bg-black/30 border border-white/5 space-y-1">
                    <p className="font-bold text-sky-300">💻 Bilgisayarınızda (PC):</p>
                    <p>• <strong className="text-white">GitHub Deposu:</strong> <code className="text-blue-300 font-mono">kullanici-adiniz/depo-adiniz</code> (Örn: <code className="text-slate-200 font-mono">ahmet/arsivim</code>).</p>
                    <p>• <strong className="text-white">Token:</strong> Kopyaladığınız <code className="text-slate-200 font-mono">ghp_...</code> kodunu yapıştırın.</p>
                    <p>• <strong className="text-white">Ayarları Kaydet</strong> butonuna basın. Artık arşivde yapacağınız her ekleme ve düzenleme sayaç rozetinin yanındaki kırmızı bulut ikonuna basarak anında GitHub'a aktarılır!</p>
                  </div>

                  <div className="p-3 rounded-lg bg-black/30 border border-white/5 space-y-1">
                    <p className="font-bold text-emerald-300">📱 Telefonunuzda (Mobil):</p>
                    <p className="text-slate-200">
                      • Mobilde tekrar sıfırdan GitHub'a girip yeni depo açmanıza veya yeni token üretmenize <strong>HİÇ GEREK YOKTUR!</strong>
                    </p>
                    <p>• Bilgisayarda girdiğiniz aynı Depo adını ve aynı <code className="text-slate-200 font-mono">ghp_...</code> kodunu telefonunuzdaki uygulamanın Ayarlar ➔ Gelişmiş Seçenekler kısmına bir kez yapıştırıp <strong className="text-white">Kaydet</strong>'e basmanız yeterlidir.</p>
                    <p>• Böylece telefonunuz doğrudan bilgisayarınızın yüklediği tüm arşive, kategorilere ve afişlere anında bağlanır.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-white/10 flex items-center justify-end bg-neutral-900/90">
              <button
                type="button"
                onClick={() => setShowGhHelp(false)}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm shadow-lg shadow-blue-600/30 transition-all cursor-pointer active:scale-95"
              >
                Anladım, Kapat
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Global In-App Dialog Component */}
      <CustomDialog options={dialogOptions} onClose={() => setDialogOptions(null)} />

      {/* Badge Spotlight Modal (Nişan İnceleme Vitrini) */}
      {spotlightBadge && (
        <BadgeSpotlightModal
          isOpen={Boolean(spotlightBadge)}
          badge={spotlightBadge}
          glowEnabled={viewSettings.badgeGlowEnabled !== false}
          onClose={() => setSpotlightBadge(null)}
        />
      )}
    </>
  );
};
