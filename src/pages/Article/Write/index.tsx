import React, { useCallback, useEffect } from 'react';
import dayjs from 'dayjs';
import Vditor from 'vditor';
import { isAxiosError, isCancel } from 'axios';
import { useBlocker, useLocation, useParams, useNavigate } from 'react-router-dom';
import { useSafeState } from 'ahooks';
import {
  Layout,
  Card,
  Select,
  DatePicker,
  notification,
  Switch,
  TreeSelect,
  Button,
  Modal,
  Input,
  List,
  Image,
  Space,
} from 'antd';
import {
  KeyOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  CommentOutlined,
  TagsOutlined,
  FolderOutlined,
} from '@ant-design/icons';
import 'vditor/dist/index.css';

import {
  article,
  articleRequest,
  articleRevision,
  ArticleApi,
  articleStatus,
  articlePublishStatus,
  articleTypes,
  articleContentFormats,
  isScheduledArticle,
} from '@/utils/apis/article';
import { tag, TagApi } from '@/utils/apis/tag';
import { category, CategoryApi } from '@/utils/apis/category';
import { vditorUploadOptions } from '@/utils/vditorConfg';
import { myLocale } from '@/utils/config';
import { MosAPI, File } from '@/utils/apis/mos';
import { isAssetTypeAnImage } from '@/utils/image_tool';
import { useAdminTheme } from '@/themeContext';
import { getAuthHeaders, getCurrentUser } from '@/utils/myaxios';
import { useLogoutGuard } from '@/components/Main/logoutGuard';

import { clearCurrentDraft, currentDraft, draftStorageKeys, hasLegacyDraft, hasUnconfirmedDraft, recoverLegacyDraft, recordUnconfirmedDraft } from './draftStorage';
import s from './index.module.scss';
import './index.scss';

const { Content, Sider } = Layout;
const { Option } = Select;

const getFileExtension = (file: File) => {
  if (file.extension_name) {
    return file.extension_name;
  }
  const fileName = file.full_name || file.url || '';
  const normalizedName = fileName.split('?')[0];
  return normalizedName.includes('.') ? normalizedName.split('.').pop() || '' : '';
};

const isMediaImage = (file: File) => isAssetTypeAnImage(getFileExtension(file));

const getErrorMessage = (error: any) =>
  error?.response?.data?.msg || error?.msg || error?.message || '请稍后重试';

const ArticleWrite: React.FC<{ article_id?: number; entryKey: string }> = ({ article_id, entryKey }) => {
  const currentId = React.useRef(article_id);
  const navigate = useNavigate();
  const { theme } = useAdminTheme();
  const [vditor, setVd] = React.useState<Vditor>();
  const [canSwitchEditor, setCanSwitchEditor] = React.useState(false);
  const editorRef = React.useRef<Vditor | null>(null);
  const plainEditor = React.useRef<HTMLTextAreaElement>(null);
  const plainChosen = React.useRef(false);
  const titleInput = React.useRef<HTMLInputElement>(null);
  const draftButton = React.useRef<HTMLButtonElement>(null);
  const focusAfterDraftSave = React.useRef(false);
  const lastField = React.useRef<HTMLElement | null>(null);
  const restoreFieldFocus = React.useRef(false);
  const richVisible = React.useRef(false);
  const [editorAccount] = React.useState<string>(() => getCurrentUser().name || '');
  const [draftKeys] = React.useState(() => draftStorageKeys(editorAccount));
  const [accountChanged, setAccountChanged] = useSafeState(false);
  const [unconfirmedDraft, setUnconfirmedDraft] = useSafeState(() => !article_id && hasUnconfirmedDraft(draftKeys));
  const [draftSavedAt, setDraftSavedAt] = useSafeState('');
  const draftTimer = React.useRef<number | undefined>(undefined);
  const [draft] = React.useState(() => currentDraft(article_id ? null : draftKeys));
  const [legacyAvailable, setLegacyAvailable] = React.useState(() => !article_id && hasLegacyDraft(draftKeys));
  const body = React.useRef(draft.body);
  const confirmedDraftBody = React.useRef<string | undefined>(undefined);
  const active = React.useRef(true);
  const dirtyRef = React.useRef(false);
  const logoutGuard = useLogoutGuard();
  const logoutDecision = React.useRef<((leave: boolean) => void) | null>(null);
  const [confirmLogout, setConfirmLogout] = React.useState(false);
  const [tagData, setTagData] = useSafeState<tag[]>([]);
  const [categoryTree, setCategoryTree] = useSafeState([]);
  const [dirty, setDirty] = useSafeState(false);
  const [lastEditedAt, setLastEditedAt] = useSafeState<string>();
  const [articleLoading, setArticleLoading] = useSafeState(Boolean(article_id));
  const [articleLoadError, setArticleLoadError] = useSafeState('');
  const [saving, setSaving] = useSafeState<'draft' | 'publish' | 'restore' | null>(null);
  const savingRef = React.useRef(false);
  const saved = React.useRef(false);
  const [previewOpen, setPreviewOpen] = useSafeState(false);
  const [mediaOpen, setMediaOpen] = useSafeState(false);
  const [mediaKeyword, setMediaKeyword] = useSafeState('');
  const [mediaFiles, setMediaFiles] = useSafeState<File[]>([]);
  const [mediaLoading, setMediaLoading] = useSafeState(false);
  const [mediaError, setMediaError] = useSafeState('');
  const mediaRequest = React.useRef(0);
  const [mediaTotal, setMediaTotal] = useSafeState(0);
  const [mediaPage, setMediaPage] = useSafeState({ current: 1, pageSize: 20, name: '' });
  const [revisionOpen, setRevisionOpen] = useSafeState(false);
  const [revisions, setRevisions] = useSafeState<articleRevision[]>([]);
  const [revisionsLoading, setRevisionsLoading] = useSafeState(false);
  const [articleEditCache, setArticleEditCache] = useSafeState(draft.metadata);
  const [articleDetail, setArticleDetail] = useSafeState<article | undefined>();
  const [savedStatus, setSavedStatus] = useSafeState<number>();

  const getEditArticle = () => articleDetail || articleEditCache;
  const articleUnavailable = Boolean(article_id && (!articleDetail || articleLoading || articleLoadError));
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (saved.current) return false;
    if (nextLocation.pathname === '/admin/login' && nextLocation.state?.loggedOut === true) return false;
    return (dirtyRef.current || savingRef.current) && currentLocation.pathname !== nextLocation.pathname;
  });

  useEffect(() => {
    if (!logoutGuard) return;
    logoutGuard.current = () => {
      if (!dirtyRef.current && !savingRef.current) return true;
      return new Promise<boolean>((resolve) => {
        logoutDecision.current = resolve;
        setConfirmLogout(true);
      });
    };
    return () => {
      logoutGuard.current = null;
      logoutDecision.current?.(false);
    };
  }, [logoutGuard]);

  const resolveLeave = (leave: boolean) => {
    if (leave && savingRef.current) return;
    restoreFieldFocus.current = !leave;
    if (logoutDecision.current) {
      logoutDecision.current(leave);
      logoutDecision.current = null;
      setConfirmLogout(false);
    } else if (blocker.state === 'blocked') {
      if (leave) blocker.proceed();
      else blocker.reset();
    }
  };

  const getContentFormat = () => getEditArticle()?.content_format || 'markdown';

  const getEditorContent = () => vditor ? vditor.getValue() : body.current;

  const getPreviewHTML = () => {
    if (getContentFormat() === 'html') {
      return getEditorContent();
    }
    if (vditor) return vditor.getHTML();
    const text = document.createElement('pre');
    text.textContent = body.current;
    return text.outerHTML;
  };

  const getPreviewDocument = () => `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin: 0; padding: 20px; color: ${theme === 'dark' ? '#ecf3ef' : '#17212b'}; background: ${theme === 'dark' ? '#18211c' : '#fff'}; font: 16px/1.8 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; overflow-wrap: anywhere; }
    img, video { max-width: 100%; height: auto; }
    pre { max-width: 100%; overflow: auto; padding: 12px; border-radius: 8px; background: ${theme === 'dark' ? '#202b25' : '#f5f7f1'}; }
    table { max-width: 100%; border-collapse: collapse; }
  </style>
</head>
<body>${getPreviewHTML()}</body>
</html>`;

  const markEdited = () => {
    if (savingRef.current || saved.current) return;
    confirmedDraftBody.current = undefined;
    dirtyRef.current = true;
    setDirty(true);
    setLastEditedAt(dayjs().format('HH:mm:ss'));
  };

  const setEditArticle = (values: any) => {
    if (articleUnavailable || savingRef.current) return;
    markEdited();
    if (articleDetail) {
      setArticleDetail({ ...articleDetail, ...values });
      return;
    }
    const metadata = { ...articleEditCache, ...values };
    setArticleEditCache(metadata);
    if (draftKeys) {
      try { localStorage.setItem(draftKeys.metadata, JSON.stringify(metadata)); } catch {
        // Keep the in-memory draft available when browser storage is full.
      }
    }
  };

  const replaceBody = useCallback((value: string) => {
    confirmedDraftBody.current = undefined;
    body.current = value;
    if (plainEditor.current) plainEditor.current.value = value;
    editorRef.current?.setValue(value, true);
  }, []);

  const cacheBody = useCallback((value: string) => {
    if (currentId.current || !draftKeys) return;
    try {
      localStorage.setItem(draftKeys.body, value);
    } catch {
      // The navigation guard also protects edits when browser storage is unavailable.
    }
  }, [draftKeys]);

  const checkAccount = useCallback(() => {
    const session = getCurrentUser();
    const matches = Boolean(editorAccount && session.token && session.name === editorAccount);
    setAccountChanged(!matches);
    if (!matches && dirtyRef.current && !saved.current) {
      cacheBody(richVisible.current && editorRef.current ? editorRef.current.getValue() : body.current);
    }
    return matches;
  }, [cacheBody, editorAccount, setAccountChanged]);

  useEffect(() => {
    const syncAccount = (event: StorageEvent) => {
      if (event.key === 'user' || event.key === null) checkAccount();
    };
    checkAccount();
    window.addEventListener('storage', syncAccount);
    window.addEventListener('focus', checkAccount);
    return () => {
      window.removeEventListener('storage', syncAccount);
      window.removeEventListener('focus', checkAccount);
    };
  }, [checkAccount]);

  const recoverDraft = () => {
    if (currentId.current || savingRef.current || saved.current || unconfirmedDraft ||
      !draftKeys || dirtyRef.current || !checkAccount()) return;
    try {
      const restored = recoverLegacyDraft(draftKeys);
      setArticleEditCache(restored.metadata);
      replaceBody(restored.body);
      setLegacyAvailable(false);
      markEdited();
    } catch (error) {
      notification.error({ message: '旧版草稿恢复失败', description: getErrorMessage(error) });
    }
  };

  const loadArticle = useCallback(async () => {
    const id = currentId.current;
    if (!id) return;
    setArticleLoading(true);
    setArticleLoadError('');
    setArticleDetail(undefined);
    try {
      const data = await ArticleApi.get_no_read(id) as any;
      if (!active.current) return;
      setArticleDetail(data);
      setSavedStatus(data.status);
      replaceBody(data?.detail?.content || '');
    } catch (error) {
      if (active.current) setArticleLoadError(getErrorMessage(error));
    } finally {
      if (active.current) setArticleLoading(false);
    }
  }, [replaceBody, setArticleDetail, setArticleLoadError, setArticleLoading, setSavedStatus]);

  const buildTree = useCallback(
    (data: any) => {
      const tree: any = [];
      data.forEach((item: category) => {
        if (item.father_uid === "" || item.father_uid === null) {
          tree.push({
            title: item.name,
            key: item.uid,
            value: item.uid,
            children: [],
          });
        } else {
          const parent = tree.find((i: any) => i.key === item.father_uid);
          if (parent) {
            parent.children!.push({
              title: item.name,
              key: item.uid,
              value: item.uid,
              children: [],
            });
          }
        }
      });
      setCategoryTree(tree);
    },
    [setCategoryTree]
  );

  const updateUnconfirmedDraft = (unconfirmed: boolean) => {
    setUnconfirmedDraft(unconfirmed);
    recordUnconfirmedDraft(draftKeys, unconfirmed);
  };

  const finishCheckedDraft = () => {
    if (!draftKeys || !checkAccount()) return;
    Modal.confirm({
      title: '清除已核对的本地草稿？',
      content: '请先核对列表中已保存的文章。此页的本地副本和之后输入的文字都会清除。',
      okText: '清除本地副本',
      cancelText: '继续核对',
      autoFocusButton: 'cancel',
      onOk: () => {
        if (!active.current || !checkAccount()) return;
        try {
          clearCurrentDraft(draftKeys);
        } catch {
          notification.error({ message: '未能清除本地副本，编辑内容仍保留在此页' });
          return;
        }
        window.clearTimeout(draftTimer.current);
        updateUnconfirmedDraft(false);
        dirtyRef.current = false;
        setDirty(false);
        navigate('/admin/article/all');
      },
    });
  };

  const saveArticle = async (status: number) => {
    if (savingRef.current || saved.current || unconfirmedDraft || !checkAccount()) return;
    const id = currentId.current;
    if (id && (!articleDetail || articleLoading || articleLoadError)) {
      notification.error({ message: '文章尚未加载完成，请重试' });
      return;
    }
    const fields = getEditArticle();
    const data: articleRequest = {
      ...fields,
      content: getEditorContent(),
      content_format: getContentFormat(),
      post_time: fields?.post_time || undefined,
      tag_uids: fields?.tags?.map(item => item.uid) || [],
      status,
    };
    const keepWriting = status === 4 && (!id || savedStatus === 4);
    savingRef.current = true;
    setSaving(status === 4 ? 'draft' : 'publish');
    try {
      if (!id) {
        cacheBody(data.content || '');
        if (keepWriting) recordUnconfirmedDraft(draftKeys, true);
      }
      const result = id
        ? await ArticleApi.patch(id, data, editorAccount)
        : await ArticleApi.create(data, editorAccount);
      const sameAccount = checkAccount();
      if (keepWriting && !id && (!Number.isSafeInteger(result?.id) || result.id < 1)) {
        updateUnconfirmedDraft(true);
        return;
      }
      if (!id) {
        window.clearTimeout(draftTimer.current);
        if (draftKeys && sameAccount) {
          if (keepWriting) recordUnconfirmedDraft(draftKeys, false);
          try {
            clearCurrentDraft(draftKeys);
          } catch {
            notification.warning({ message: '浏览器未能清理本地草稿' });
          }
        }
      }
      dirtyRef.current = false;
      setDirty(false);
      if (keepWriting && active.current && sameAccount) {
        const confirmedBody = result?.detail?.content ?? data.content;
        if (confirmedBody !== undefined && confirmedBody !== data.content) replaceBody(confirmedBody);
        confirmedDraftBody.current = confirmedBody;
        // Leave automatic summaries and publication dates unset until the author supplies them.
        setArticleDetail({ ...result, summary: data.summary || '', post_time: data.post_time || '' });
        setSavedStatus(4);
        setDraftSavedAt(dayjs().format('HH:mm'));
        focusAfterDraftSave.current = true;
        if (!id) currentId.current = result.id;
        return;
      }
      saved.current = true;
      notification.success({ message: id ? '更新成功' : '保存成功' });
      if (active.current && sameAccount) {
        navigate('/admin/article/all');
      } else {
        savingRef.current = false;
        setSaving(null);
      }
    } catch (error) {
      checkAccount();
      if (!id && status === 4 && isAxiosError(error) && !isCancel(error) &&
        ((error.request && !error.response) || (error.response?.status ?? 0) >= 500)) {
        updateUnconfirmedDraft(true);
      } else {
        if (!id && keepWriting) recordUnconfirmedDraft(draftKeys, false);
        setDraftSavedAt('');
        notification.error({
          message: id ? '更新失败' : '保存失败',
          description: getErrorMessage(error),
        });
      }
    } finally {
      if (!saved.current) {
        savingRef.current = false;
        setSaving(null);
      }
    }
  };

  useEffect(() => {
    if (!focusAfterDraftSave.current || !article_id || saving) return;
    const frame = requestAnimationFrame(() => {
      focusAfterDraftSave.current = false;
      if (!active.current || accountChanged || confirmLogout || blocker.state === 'blocked') return;
      const focused = document.activeElement;
      if (focused && focused !== document.body && focused !== lastField.current &&
        focused !== draftButton.current && focused.id !== 'admin-content') return;
      const last = lastField.current;
      const collapsedField = last?.closest('details:not([open])') && last.tagName !== 'SUMMARY';
      const target = last?.isConnected && !last.closest('[hidden], [inert]') && !collapsedField ? last : titleInput.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [article_id, saving, draftSavedAt, accountChanged, confirmLogout, blocker.state]);

  useEffect(() => {
    if (!draftSavedAt || saving || dirty || accountChanged) return;
    if (blocker.state === 'blocked') {
      blocker.proceed();
    } else if (blocker.state === 'unblocked' && !article_id && currentId.current) {
      navigate(`/admin/article/write/${currentId.current}`, { replace: true, state: { draftEntryKey: entryKey } });
    }
  }, [draftSavedAt, saving, dirty, accountChanged, blocker, article_id, entryKey, navigate]);

  const loadMediaFiles = async (name = '', current = 1, pageSize = 20) => {
    const version = ++mediaRequest.current;
    setMediaPage({ current, pageSize, name });
    setMediaLoading(true);
    setMediaError('');
    try {
      const data: any = await MosAPI.getList(current, pageSize, name);
      if (version !== mediaRequest.current) return;
      setMediaFiles(data.data || []);
      setMediaTotal(data.total || 0);
    } catch (error) {
      if (version === mediaRequest.current) setMediaError(getErrorMessage(error));
    } finally {
      if (version === mediaRequest.current) setMediaLoading(false);
    }
  };

  const openMediaLibrary = () => {
    setMediaOpen(true);
    loadMediaFiles(mediaKeyword, 1, mediaPage.pageSize);
  };

  const insertMedia = (file: File) => {
    const imageAlt = file.note?.trim() || file.full_name;
    const markdown = isMediaImage(file)
      ? `![${imageAlt}](${file.url})`
      : `[${file.full_name}](${file.url})`;
    if (vditor) {
      vditor.insertValue(markdown);
    } else if (plainEditor.current) {
      const input = plainEditor.current;
      input.setRangeText(markdown, input.selectionStart, input.selectionEnd, 'end');
      replaceBody(input.value);
      cacheBody(input.value);
    }
    markEdited();
    setMediaOpen(false);
  };

  const loadRevisions = useCallback(async () => {
    if (!article_id) {
      return;
    }
    setRevisionsLoading(true);
    try {
      setRevisions(await ArticleApi.revisions(article_id));
    } catch (error) {
      notification.error({ message: '版本历史加载失败', description: getErrorMessage(error) });
    } finally {
      setRevisionsLoading(false);
    }
  }, [article_id, setRevisions, setRevisionsLoading]);

  const openRevisionHistory = () => {
    setRevisionOpen(true);
    void loadRevisions();
  };

  const restoreRevision = (revision: articleRevision) => {
    if (!article_id || !checkAccount()) {
      return;
    }
    Modal.confirm({
      title: '恢复这个版本？',
      content: <>
        <p>{dayjs(revision.created_at).format('YYYY-MM-DD HH:mm')} · {revision.title}</p>
        {dirtyRef.current && <p>恢复后将替换当前未保存的修改。</p>}
      </>,
      autoFocusButton: 'cancel',
      okText: '恢复',
      cancelText: '取消',
      onOk: async () => {
        if (savingRef.current || !checkAccount()) return;
        savingRef.current = true;
        setSaving('restore');
        try {
          const restored = await ArticleApi.restoreRevision(article_id, revision.id, editorAccount);
          if (!active.current) return;
          if (!checkAccount()) {
            notification.success({ message: '原账号的文章版本已恢复，当前编辑内容仍保留在此页' });
            return;
          }
          setArticleDetail(restored);
          setSavedStatus(restored.status);
          setDraftSavedAt('');
          replaceBody(restored?.detail?.content || '');
          dirtyRef.current = false;
          setDirty(false);
          notification.success({ message: '版本已恢复' });
          await loadRevisions();
        } catch (error) {
          checkAccount();
          notification.error({ message: '恢复失败', description: getErrorMessage(error) });
        } finally {
          savingRef.current = false;
          setSaving(null);
        }
      },
    });
  };

  useEffect(() => {
    active.current = true;
    let disposed = false;
    void loadArticle();
    const vditor = new Vditor('vditor', {
      height: Math.max(520, window.innerHeight - 280),
      after: () => {
        if (disposed) {
          vditor.destroy();
          return;
        }
        editorRef.current = vditor;
        vditor.setValue(body.current, true);
        if (plainChosen.current) {
          setCanSwitchEditor(true);
        } else {
          richVisible.current = true;
          setVd(vditor);
        }
      },
      cache: { enable: false },
      upload: {
        ...vditorUploadOptions,
        validate: () => checkAccount() || '请切回原账号后再上传文件',
        setHeaders: () => {
          const session = getCurrentUser();
          return session.name === editorAccount ? getAuthHeaders(session) : {};
        },
      },
      input: (value) => {
        // Vditor can report the last keystroke after its save has already completed.
        if (disposed || savingRef.current || saved.current || !richVisible.current || value === confirmedDraftBody.current) return;
        markEdited();
        cacheBody(value);
      },
    });
    const editorElement = document.getElementById('vditor');
    const visualViewport = window.visualViewport;
    const syncEditorViewport = () => {
      editorElement?.style.setProperty(
        '--editor-viewport-height',
        `${visualViewport?.height || window.innerHeight}px`,
      );
    };
    syncEditorViewport();
    const persistBody = () => {
      window.clearTimeout(draftTimer.current);
      if (!currentId.current && dirtyRef.current) {
        cacheBody(editorRef.current && richVisible.current
          ? editorRef.current.getValue() : body.current);
      }
    };
    window.addEventListener('pagehide', persistBody);
    window.addEventListener('resize', syncEditorViewport);
    visualViewport?.addEventListener('resize', syncEditorViewport);
    TagApi.getList().then((data) => {
      setTagData(data);
    }).catch(() => undefined);
    CategoryApi.getArticleList().then((data) => {
      buildTree(data);
    }).catch(() => undefined);
    return () => {
      persistBody();
      disposed = true;
      active.current = false;
      window.removeEventListener('pagehide', persistBody);
      window.removeEventListener('resize', syncEditorViewport);
      visualViewport?.removeEventListener('resize', syncEditorViewport);
      editorRef.current?.destroy();
      editorRef.current = null;
    };
  }, [loadArticle, setTagData, buildTree, cacheBody, checkAccount, editorAccount]);

  useEffect(() => {
    vditor?.setTheme(
      theme === 'dark' ? 'dark' : 'classic',
      theme === 'dark' ? 'dark' : 'light',
    );
  }, [theme, vditor]);

  useEffect(() => {
    if (!dirty && !saving) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (saved.current || (!dirtyRef.current && !savingRef.current)) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, saving]);

  const currentStatus = getEditArticle()?.status || 1;
  const publishStatus = currentStatus === 2 ? 2 : 1;
  const scheduled = isScheduledArticle({ status: publishStatus, post_time: getEditArticle()?.post_time });
  const previouslyPublished = savedStatus === 1 || savedStatus === 2;
  const publishLabel = scheduled ? '定时发布' : previouslyPublished ? '保存更改' : '立即发布';
  const legacyStatus = !articlePublishStatus.has(currentStatus);

  return (
    <div className="admin-write-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">{article_id ? '编辑文章' : '撰写新文章'}</h1>
        </div>
      </div>
      {article_id && articleLoading && (
        <div className={s.articleLoadState} role="status">正在加载文章详情...</div>
      )}
      {article_id && articleLoadError && (
        <div className={s.articleLoadError} role="alert">
          <span>文章加载失败：{articleLoadError}</span>
          <Button disabled={articleLoading} onClick={() => void loadArticle()}>
            重试
          </Button>
        </div>
      )}
      {accountChanged && !saved.current && !revisionOpen && (
        <div className={s.articleLoadError} role="alert">
          登录账号已变化。当前内容仍保留在此页，请切回原账号后再保存。
        </div>
      )}
      {saved.current && !saving && (
        <div className={s.articleLoadState} role="status">
          <span>文章已保存到原账号，此页内容仍保留。</span>
          <Button onClick={() => navigate('/admin/article/all')}>返回文章列表</Button>
        </div>
      )}
      {legacyAvailable && !currentId.current && !saving && !saved.current && !unconfirmedDraft && !dirty && !accountChanged && (
        <div className={s.articleLoadState}>
          <span>此浏览器留有一份未记录所属账号的旧版草稿。</span>
          <Button onClick={recoverDraft}>恢复旧版草稿到当前账号</Button>
        </div>
      )}
      {unconfirmedDraft && !accountChanged && (
        <div className={s.articleLoadError} role="alert">
          <Space wrap>
            <span>未能确认草稿是否已创建，当前内容已保留。</span>
            <a href="/admin/article/all" target="_blank" rel="noreferrer">在新标签页核对文章</a>
            <Button onClick={() => { if (checkAccount()) updateUnconfirmedDraft(false); }}>已核对，没有这篇草稿</Button>
            <Button onClick={finishCheckedDraft}>已找到，清除本地副本</Button>
          </Space>
        </div>
      )}
      <div className={s.primaryActions}>
        {!saved.current && !saving && !unconfirmedDraft && (dirty || draftSavedAt) && (
          <span role="status" className={s.autoSaveText}>{dirty ? '有未保存修改' : `草稿已保存 ${draftSavedAt}`}</span>
        )}
        <button
          ref={draftButton}
          className={s.savePost}
          disabled={Boolean(saving) || saved.current || unconfirmedDraft || articleUnavailable || accountChanged}
          aria-busy={saving === 'draft'}
          onClick={() => void saveArticle(4)}>
          {saving === 'draft' ? '正在保存草稿…' : previouslyPublished ? '转为草稿' : '保存草稿'}
        </button>
        <button
          className={s.postSubmit}
          disabled={Boolean(saving) || saved.current || unconfirmedDraft || articleUnavailable || accountChanged}
          aria-busy={saving === 'publish'}
          onClick={() => void saveArticle(publishStatus)}>
          {saving === 'publish' ? '正在保存…' : publishLabel}
        </button>
      </div>
    <Layout
      className={s.writeLayout}
      inert={Boolean(saving) || saved.current || articleUnavailable || accountChanged}
      onFocusCapture={(event) => { lastField.current = event.target as HTMLElement; }}
    >
      <Content className={s.content}>
        <input
          ref={titleInput}
          placeholder="添加标题"
          aria-label="文章标题"
          className={s.articleTitle}
          value={getEditArticle()?.title || ''}
          onChange={(event) => {
            setEditArticle({ title: event.target.value });
          }}></input>
        <textarea
          ref={plainEditor}
          aria-label="文章正文"
          className={s.plainEditor}
          placeholder="输入文章正文"
          defaultValue={draft.body}
          hidden={Boolean(vditor)}
          onFocus={() => { plainChosen.current = true; }}
          onChange={(event) => {
            plainChosen.current = true;
            body.current = event.target.value;
            markEdited();
            if (!article_id) {
              window.clearTimeout(draftTimer.current);
              draftTimer.current = window.setTimeout(() => cacheBody(body.current), 400);
            }
          }}
        />
        <div hidden={!vditor} onInputCapture={markEdited}>
          <div id="vditor" className="vditor" />
        </div>
        <Space wrap style={{ marginTop: 12 }}>
          <Button onClick={() => setPreviewOpen(true)}>预览</Button>
          <Button onClick={openMediaLibrary}>媒体库</Button>
          {article_id && <Button onClick={openRevisionHistory}>版本历史</Button>}
          <span className={s.autoSaveText}>
            {lastEditedAt ? `最近编辑 ${lastEditedAt}` : '等待编辑'}
          </span>
          {canSwitchEditor && !vditor && getContentFormat() === 'markdown' && (
            <Button onClick={() => {
              const editor = editorRef.current;
              if (!editor) return;
              editor.setValue(body.current, true);
              richVisible.current = true;
              setVd(editor);
              requestAnimationFrame(() => { if (editorRef.current === editor) editor.focus(); });
            }}>使用 Markdown 编辑器</Button>
          )}
        </Space>
        <details className={s.articleOptions}>
          <summary>链接、摘要、SEO 与分享设置</summary>
          <label htmlFor="article-slug" className={s.slugLabel}>自定义链接</label>
          <input
            id="article-slug"
            placeholder="自定义链接 slug"
            aria-label="自定义链接 slug"
            className={s.articleSlug}
            value={getEditArticle()?.slug || ''}
            onChange={(event) => {
              setEditArticle({ slug: event.target.value });
            }}
          />
          <section className={s.summarySection} aria-labelledby="article-summary-label">
            <div className={s.summaryHeading}>
              <label id="article-summary-label" htmlFor="article-summary">文章摘要</label>
              <span>用于列表与分享预览</span>
            </div>
            <Input.TextArea
              id="article-summary"
              placeholder="用于文章列表和分享预览，留空则自动从正文生成"
              value={getEditArticle()?.summary || ''}
              maxLength={255}
              showCount
              autoSize={{ minRows: 3, maxRows: 5 }}
              onChange={(event) => setEditArticle({ summary: event.target.value })}
            />
            <div className={s.summaryPreview} aria-label="列表和分享摘要预览">
              <span>列表 / 分享摘要预览</span>
              <strong>{getEditArticle()?.title?.trim() || '文章标题预览'}</strong>
              <p>{getEditArticle()?.summary?.trim() || '留空后将自动从正文提取摘要。'}</p>
            </div>
          </section>
          <section className={s.summarySection} aria-labelledby="article-seo-label">
            <div className={s.summaryHeading}>
              <label id="article-seo-label">搜索与分享</label>
              <span>留空时使用文章标题、摘要与站点分享图</span>
            </div>
            <Input
              aria-label="SEO 标题"
              placeholder="SEO 标题"
              maxLength={160}
              value={(getEditArticle() as any)?.seo_title || ''}
              onChange={(event) => setEditArticle({ seo_title: event.target.value })}
            />
            <Input.TextArea
              aria-label="SEO 描述"
              placeholder="SEO 描述"
              maxLength={255}
              showCount
              autoSize={{ minRows: 2, maxRows: 4 }}
              value={(getEditArticle() as any)?.seo_description || ''}
              onChange={(event) => setEditArticle({ seo_description: event.target.value })}
            />
            <Input
              aria-label="分享图地址"
              placeholder="分享图地址，例如 /storage/share.jpg"
              maxLength={512}
              value={(getEditArticle() as any)?.share_image || ''}
              onChange={(event) => setEditArticle({ share_image: event.target.value })}
            />
          </section>
        </details>
      </Content>
      <Sider
        className={s.sider}
        theme={theme}>
        <div className={s.submitDiv}>
          <Card
            title={
              <p
                style={{
                  fontSize: '14px',
                  fontWeight: 'bold',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}>
                发布
              </p>
            }
            headStyle={{
              padding: '1px 4px',
              minHeight: '36px',
            }}
            bodyStyle={{
              padding: '0px',
            }}>
            <div className={s.postSettingDiv}>
              <div
                className={s.postSettingSection}
              >
                <KeyOutlined />
                <span>状态：</span>
                <Select
                  style={{ width: '60%' }}
                  aria-label="文章状态"
                  value={currentStatus}
                  onChange={(value) => {
                    setEditArticle({ status: value });
                  }}>
                  {Array.from(articlePublishStatus).map(item => (
                    <Option value={item[0]} key={item[0]}>{item[1]}</Option>
                  ))}
                  {legacyStatus && (
                    <Option value={currentStatus} disabled>{articleStatus.get(currentStatus)}（旧状态）</Option>
                  )}
                </Select>
              </div>
              <div
                className={s.postSettingSection}
              >
                <KeyOutlined />
                <span>类型：</span>
                <Select
                  aria-label="内容类型"
                  style={{ width: '60%' }}
                  value={getEditArticle()?.type || 1}
                  onChange={(value) => {
                    setEditArticle({ type: value });
                  }}>
                  {Array.from(articleTypes).map(item => (
                    <Option value={item[0]} key={item[0]}>{item[1]}</Option>
                  ))}
                </Select>
              </div>
              <div
                className={s.postSettingSection}
              >
                <CodeOutlined />
                <span>格式：</span>
                <Select
                  aria-label="内容格式"
                  style={{ width: '60%' }}
                  value={getContentFormat()}
                  onChange={(value) => {
                    setEditArticle({ content_format: value });
                  }}>
                  {Array.from(articleContentFormats).map(item => (
                    <Option value={item[0]} key={item[0]}>{item[1]}</Option>
                  ))}
                </Select>
              </div>
              <div className={s.postSettingSection}>
                <ClockCircleOutlined />
                <span>{scheduled ? '定时发布时间' : '发布时间'}</span>
                <DatePicker
                  showTime
                  aria-label="发布时间"
                  format="YYYY-MM-DDTHH:mm:ssZ"
                  locale={myLocale.DatePicker}
                  value={getEditArticle()?.post_time ? dayjs(getEditArticle()?.post_time) : null}
                  onChange={(_, dateString) => {
                    setEditArticle({ post_time: dateString });
                  }}
                />
              </div>
            </div>
            <div className={s.bottomPostDiv}>
              <CommentOutlined />
              <span>是否允许评论</span>
              <Switch
                aria-label="允许评论"
                checked={Boolean(getEditArticle()?.is_allow_comment)}
                onChange={(checked) => {
                  setEditArticle({ is_allow_comment: checked });
                }}
              />
            </div>
            <div className={s.passwordDiv}>
              <KeyOutlined />
              <span>访问密码: </span>
              <input
                placeholder="访问密码"
                aria-label="访问密码"
                type="password"
                value={(getEditArticle() as any)?.password || ''}
                onChange={(event) => {
                  setEditArticle({ password: event.target.value, clear_password: false });
                }}
              />
              {(getEditArticle() as any)?.is_password_protected && (
                <button
                  type="button"
                  className={s.clearPassword}
                  onClick={() => setEditArticle({ password: '', clear_password: true })}
                >
                  清除密码
                </button>
              )}
            </div>
            {/* tag标签 */}
            <div className={s.tagDiv}>
              <TagsOutlined />
              <span>标签: </span>
              <Select
                aria-label="标签"
                loading={articleLoading}
                showSearch
                allowClear
                mode="multiple"
                style={{ width: '100%' }}
                value={Array.from(getEditArticle()?.tags || [], (tag) =>
                  String(tag.uid)
                )}
                onChange={(value) => {
                  let tags: tag[] = [];
                  value.forEach((TagID) => {
                    tags.push({ uid: TagID, name: '' } as tag);
                  });
                  setEditArticle({ tags });
                }}>
                {tagData.map((d) => (
                  <Option key={d.uid}>{d.name}</Option>
                ))}
              </Select>
            </div>
            <div className={s.categoryDiv}>
              <FolderOutlined />
              <span>分类: </span>
              <br />
              <TreeSelect
                aria-label="分类"
                value={getEditArticle()?.category_uid || null}
                treeData={categoryTree}
                style={{ width: '100%' }}
                onChange={(value) => {
                  setEditArticle({ category_uid: value });
                }}></TreeSelect>
            </div>
          </Card>
        </div>
      </Sider>
      <Modal
        title="版本历史"
        open={revisionOpen}
        onCancel={() => setRevisionOpen(false)}
        footer={null}
        width={680}>
        {accountChanged && <p role="alert">登录账号已变化，请切回原账号后再恢复版本。</p>}
        <List
          loading={revisionsLoading}
          dataSource={revisions}
          locale={{ emptyText: '暂无历史版本；下次保存时会保留当前版本。' }}
          renderItem={(revision) => (
            <List.Item actions={[
              <Button type="link" disabled={accountChanged} onClick={() => restoreRevision(revision)}>恢复</Button>,
            ]}>
              <List.Item.Meta
                title={revision.title || '未命名版本'}
                description={`${dayjs(revision.created_at).format('YYYY-MM-DD HH:mm')} · /${revision.slug}`}
              />
            </List.Item>
          )}
        />
      </Modal>
      <Modal
        title="文章预览"
        open={previewOpen}
        onCancel={() => setPreviewOpen(false)}
        footer={null}
        width={860}>
        <iframe
          title="文章预览内容"
          className={s.previewFrame}
          sandbox=""
          srcDoc={previewOpen ? getPreviewDocument() : undefined}
        />
      </Modal>
      <Modal
        title="媒体库"
        className="admin-media-modal"
        open={mediaOpen}
        onCancel={() => {
          mediaRequest.current += 1;
          setMediaOpen(false);
        }}
        footer={null}
        width={760}>
        <Input.Search
          allowClear
          placeholder="搜索文件名"
          style={{ marginBottom: 12 }}
          value={mediaKeyword}
          onChange={(event) => setMediaKeyword(event.target.value)}
          onSearch={(value) => {
            setMediaKeyword(value);
            loadMediaFiles(value, 1, mediaPage.pageSize);
          }}
        />
        {mediaError ? <div role="alert" className={s.articleLoadError}>
          <span>媒体库加载失败：{mediaError}</span>
          <Button onClick={() => void loadMediaFiles(mediaPage.name, mediaPage.current, mediaPage.pageSize)}>重试</Button>
        </div> : <List
          loading={mediaLoading}
          dataSource={mediaFiles}
          grid={{ gutter: 12, xs: 1, sm: 2, md: 3 }}
          pagination={{
            total: mediaTotal,
            current: mediaPage.current,
            pageSize: mediaPage.pageSize,
            showSizeChanger: true,
            onChange: (current, pageSize) => loadMediaFiles(mediaPage.name, current, pageSize),
          }}
          renderItem={(file) => (
            <List.Item>
              <button className={s.mediaItem} type="button" disabled={mediaLoading} onClick={() => insertMedia(file)}>
                {isMediaImage(file) ? (
                  <Image src={file.url} preview={false} />
                ) : (
                  <span className={s.filePreview}>{file.extension_name || 'file'}</span>
                )}
                <span>{file.full_name}</span>
              </button>
            </List.Item>
          )}
        />}
      </Modal>
    </Layout>
    <Modal
      wrapClassName="article-leave-confirmation"
      title={saving ? '正在保存文章' : confirmLogout ? '退出当前账号？' : '离开文章编辑页？'}
      open={blocker.state === 'blocked' || confirmLogout}
      okText={confirmLogout ? '确认退出' : article_id ? '放弃修改并离开' : '离开编辑页'}
      cancelText="继续编辑"
      cancelButtonProps={{ autoFocus: true }}
      okButtonProps={{ danger: Boolean(article_id), disabled: Boolean(saving) }}
      onOk={() => resolveLeave(true)}
      onCancel={() => resolveLeave(false)}
      afterClose={() => {
        if (!restoreFieldFocus.current) return;
        restoreFieldFocus.current = false;
        const focused = document.activeElement as HTMLElement | null;
        if (!focused || focused === document.body || !focused.isConnected
          || focused.closest('.article-leave-confirmation, .admin-nav-drawer:not(.ant-drawer-open), [inert], [hidden]')) {
          const last = lastField.current;
          const target = last?.isConnected && last.getClientRects().length ? last : titleInput.current;
          (target ?? document.getElementById('admin-content'))?.focus({ preventScroll: true });
        }
      }}
    >
      {saving ? '请等待本次操作完成。' : dirty || !draftSavedAt ? '当前修改尚未保存到站点。' : '草稿已保存到站点。'}
    </Modal>
    </div>
  );
};

export default function ArticleWriteRoute() {
  const { id } = useParams();
  const { key, state } = useLocation();
  // Promoting a new draft replaces its URL while retaining this editor, selection and undo history.
  const editorKey = id && !state?.draftEntryKey ? `article:${id}` : `draft:${state?.draftEntryKey || key}`;
  return <ArticleWrite key={editorKey} article_id={id ? Number(id) : undefined} entryKey={key} />;
}
