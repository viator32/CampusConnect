import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Heart, MessageCircle, Share2, Bookmark, Loader2 } from 'lucide-react';
import { bookmarksService } from '../../bookmarks/services/BookmarksService';
import Toast from '../../../components/Toast';
import { ApiError } from '../../../services/api';
import Button from '../../../components/Button';
import SharePopup from '../../../components/SharePopup';
import Avatar from '../../../components/Avatar';
import ImageLightbox from '../../../components/ImageLightbox';
import { clubService } from '../../clubs/services/ClubService';
import { useProfile } from '../../profile/hooks/useProfile';
import { type FeedItem, type FeedEventItem, type FeedKind, type FeedPost, feedService } from '../services/FeedService';
import { formatDateTime } from '../../../utils/date';
import FeedEventCard from '../components/FeedEventCard';

const isEvent = (item: FeedItem): item is FeedEventItem => 'type' in item && item.type === 'event';
const PAGE_SIZE = 10;
type Page = { loaded: boolean; hasMore: boolean; pending: boolean; error?: string };
const initialPage = (): Page => ({ loaded: false, hasMore: true, pending: false });
const keyFor = (item: FeedItem) => isEvent(item) ? 'event:' + item.id : 'post:' + item.id;

/**
 * Unified feed combining upcoming events and recent posts.
 * Supports infinite scroll, bookmarking, liking, and event joins.
 */
export default function FeedPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useProfile();

  const [items, setItems] = useState<FeedItem[]>([]);
  const [activeTab, setActiveTab] = useState<FeedKind>('posts');
  const [pages, setPages] = useState<Record<FeedKind, Page>>({ posts: initialPage(), events: initialPage() });
  const cursors = useRef<Record<FeedKind, { next: number; more: boolean }>>({
    posts: { next: 0, more: true }, events: { next: 0, more: true },
  });
  const requests = useRef<Partial<Record<FeedKind, AbortController>>>({});
  const loader = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async (kind: FeedKind) => {
    const cursor = cursors.current[kind];
    if (requests.current[kind] || !cursor.more) return;
    const controller = new AbortController();
    requests.current[kind] = controller;
    setPages(previous => ({ ...previous, [kind]: { ...previous[kind], pending: true, error: undefined } }));
    try {
      const next = await feedService.getPage(kind, cursor.next, PAGE_SIZE, controller.signal);
      if (controller.signal.aborted) return;
      cursor.next += next.length;
      cursor.more = next.length >= PAGE_SIZE;
      setItems(previous => {
        const seen = new Set(previous.map(keyFor));
        return [...previous, ...next.filter(item => {
          const key = keyFor(item);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })];
      });
      setPages(previous => ({ ...previous, [kind]: { ...previous[kind], loaded: true, hasMore: cursor.more } }));
    } catch {
      if (!controller.signal.aborted) {
        setPages(previous => ({
          ...previous, [kind]: { ...previous[kind], error: 'Could not load ' + kind + '. Please try again.' },
        }));
      }
    } finally {
      if (requests.current[kind] === controller) delete requests.current[kind];
      if (!controller.signal.aborted) {
        setPages(previous => ({ ...previous, [kind]: { ...previous[kind], pending: false } }));
      }
    }
  }, []);

  useEffect(() => {
    const requestsByKind = requests.current;
    return () => {
      Object.values(requestsByKind).forEach(controller => controller.abort());
      delete requestsByKind.posts;
      delete requestsByKind.events;
    };
  }, []);

  const page = pages[activeTab];
  useEffect(() => {
    if (!page.loaded) void loadMore(activeTab);
  }, [activeTab, loadMore, page.loaded]); // Only the first visit to a tab triggers its initial load.

  const visibleItems = items.filter(item => activeTab === 'events' ? isEvent(item) : !isEvent(item));
  useEffect(() => {
    const target = loader.current;
    if (!target || !page.loaded || page.pending || !page.hasMore || page.error
        || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadMore(activeTab);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [activeTab, loadMore, page.loaded, page.pending, page.hasMore, page.error, visibleItems.length]);

  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  const [sharePostId, setSharePostId] = useState<string | null>(null);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  useEffect(() => {
    const loadBookmarks = async () => {
      try {
        const list = await bookmarksService.getAll();
        setBookmarked(new Set(list.map(b => b.id)));
      } catch {}
    };
    loadBookmarks();
  }, []);

  const toggleBookmark = async (post: FeedPost) => {
    const prev = new Set(bookmarked);
    const isBookmarked = prev.has(post.id);
    if (isBookmarked) {
      setBookmarked(next => {
        const copy = new Set(next);
        copy.delete(post.id);
        return copy;
      });
    } else {
      setBookmarked(next => {
        const copy = new Set(next);
        copy.add(post.id);
        return copy;
      });
    }
    try {
      if (isBookmarked) {
        await bookmarksService.remove(post.id);
      } else {
        await bookmarksService.add(post.id);
      }
    } catch (err) {
      setBookmarked(prev);
      setBookmarkError('Failed to update bookmark');
    }
  };

  const toggleLike = async (post: FeedPost) => {
    const isLiked = post.liked ?? false;
    setItems(prev =>
      prev.map(item =>
        isEvent(item)
          ? item
          : item.id === post.id
            ? { ...item, liked: !isLiked, likes: item.likes + (isLiked ? -1 : 1) }
            : item
      )
    );
    try {
      if (isLiked) await clubService.unlikePost(post.id);
      else await clubService.likePost(post.id);
    } catch (e) {
      const err = e as any;
      if (err instanceof ApiError && err.status === 403) {
        setActionError('You do not have permission to like posts.');
      }
      setItems(prev =>
        prev.map(item =>
          isEvent(item)
            ? item
            : item.id === post.id
              ? { ...item, liked: isLiked, likes: item.likes + (isLiked ? 1 : -1) }
              : item
        )
      );
    }
  };


  return (
    <div className="flex flex-col space-y-4">
      <div className="flex space-x-4 border-b">
        <button
          onClick={() => setActiveTab('posts')}
          aria-pressed={activeTab === 'posts'}
          className={`px-4 py-2 -mb-px font-medium ${
            activeTab === 'posts'
              ? 'border-b-2 border-orange-500 text-orange-500'
              : 'text-gray-600'
          }`}
        >
          Recent Posts
        </button>
        <button
          onClick={() => setActiveTab('events')}
          aria-pressed={activeTab === 'events'}
          className={`px-4 py-2 -mb-px font-medium ${
            activeTab === 'events'
              ? 'border-b-2 border-orange-500 text-orange-500'
              : 'text-gray-600'
          }`}
        >
          Events
        </button>
      </div>
      <div className="flex space-x-6">
        <main className="flex-1 space-y-4">
          {page.loaded && !page.pending && !page.error && visibleItems.length === 0 && (
            <p className="text-center text-gray-500">No {activeTab} to show.</p>
          )}
          {actionError && <Toast message={actionError} onClose={() => setActionError(null)} />}
          <div className="space-y-4">
            {visibleItems.map(item => {
            if (isEvent(item)) return <FeedEventCard key={item.id} event={item} viewerId={user?.id} />;

            const post = item;
            return (
              <div
                key={post.id}
                className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 cursor-pointer"
                onClick={() =>
                  navigate(`/posts/${post.id}` as string, {
                    state: { from: location.pathname },
                  })
                }
              >
                <div className="flex items-center gap-3 mb-2">
                  <Avatar avatar={post.authorAvatar} size={32} />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-900">{post.author}</span>
                      {post.clubName && (
                        <span className="text-sm text-gray-500 flex items-center gap-1">
                          {post.clubImage && <span className="mr-0.5">{post.clubImage}</span>}
                          • {post.clubName}
                        </span>
                      )}
                      <span className="text-sm text-gray-500">• {formatDateTime(post.time)}</span>
                    </div>
                  </div>
                </div>
                <p className="text-gray-700 mb-3">{post.content}</p>
                {post.picture && (
                  <button
                    className="w-full rounded-lg bg-gray-100 mb-3 flex items-center justify-center h-64 md:h-80 lg:h-96 overflow-hidden"
                    onClick={(e) => { e.stopPropagation(); setLightboxSrc(post.picture!); }}
                    aria-label="Open image"
                  >
                    <img
                      src={post.picture}
                      alt="attachment"
                      className="max-h-full max-w-full object-contain"
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                )}
                <div className="flex items-center gap-6 text-gray-500 mb-2">
                  <button
                    className="flex items-center gap-1 hover:text-orange-500"
                    onClick={e => {
                      e.stopPropagation();
                      toggleLike(post);
                    }}
                  >
                    <Heart className={`w-4 h-4 ${post.liked ? 'text-orange-500' : ''}`} />
                    <span className="text-sm">{post.likes}</span>
                  </button>
                  <button
                    className="flex items-center gap-1 hover:text-orange-500"
                    onClick={e => {
                      e.stopPropagation();
                      navigate(`/posts/${post.id}` as string, {
                        state: { from: location.pathname },
                      });
                    }}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="text-sm">{post.comments}</span>
                  </button>
                  <div className="relative" onClick={e => e.stopPropagation()}>
                    <button
                      className="flex items-center gap-1 hover:text-orange-500"
                      onClick={() =>
                        setSharePostId(prev => (prev === post.id ? null : post.id))
                      }
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    {sharePostId === post.id && (
                      <SharePopup
                        url={`${window.location.origin}/posts/${post.id}`}
                        onClose={() => setSharePostId(null)}
                      />
                    )}
                  </div>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      toggleBookmark(post);
                    }}
                    className="flex items-center gap-1 hover:text-orange-500"
                  >
                    <Bookmark className={`w-4 h-4 ${bookmarked.has(post.id) ? 'text-orange-500' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div ref={loader} aria-hidden="true" />
        {(!page.loaded || page.pending) && !page.error && (
          <p role="status" className="flex items-center justify-center gap-2 py-4 text-gray-600">
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> Loading {activeTab}…
          </p>
        )}
        {page.error && (
          <div className="space-y-2 py-3 text-center">
            <p role="alert" className="text-red-700">{page.error}</p>
            <Button type="button" variant="outline" onClick={() => void loadMore(activeTab)}>Try again</Button>
          </div>
        )}
        {page.loaded && !page.pending && !page.error && page.hasMore && (
          <div className="text-center">
            <Button type="button" variant="outline" onClick={() => void loadMore(activeTab)}>
              Load more {activeTab}
            </Button>
          </div>
        )}
      </main>
        {bookmarkError && (
          <Toast message={bookmarkError} onClose={() => setBookmarkError(null)} />
        )}
        {lightboxSrc && (
          <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
        )}
      </div>
    </div>
  );
}
