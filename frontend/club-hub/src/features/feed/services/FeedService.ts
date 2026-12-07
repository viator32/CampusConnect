import { BaseService } from '../../../services/BaseService';
import type { Comment } from '../../clubs/types';

/** Post item appearing in the feed. */
export interface FeedPost {
  id: string;
  clubId: string;
  clubName: string;
  clubImage: string;
  author: string;
  authorAvatar?: string;
  content: string;
  likes: number;
  liked?: boolean;
  comments: number;
  time: string;
  picture?: string;
  commentsList?: Comment[];
}

export interface FeedEventItem {
  type: 'event';
  id: string;
  clubId: string;
  clubName: string;
  clubImage: string;
  title: string;
  date: string | null;
  time: string | null;
  location?: string;
  description?: string;
  status: string;
  visibility: string;
  capacity: number | null;
  joinedCount: number;
}

export type FeedItem = FeedPost | FeedEventItem;
export type FeedKind = 'posts' | 'events';

export class FeedService extends BaseService {
  /** The API paginates posts and events independently. Request only the active stream. */
  async getPage(kind: FeedKind, offset = 0, limit = 10, signal?: AbortSignal): Promise<FeedItem[]> {
    const params = new URLSearchParams({
      postOffset: String(kind === 'posts' ? offset : 0),
      postLimit: String(kind === 'posts' ? limit : 0),
      eventOffset: String(kind === 'events' ? offset : 0),
      eventLimit: String(kind === 'events' ? limit : 0),
    });
    const data = await this.api.request<{ posts: unknown[]; events: unknown[] }>(
      '/feed?' + params, { signal },
    );
    const stream = data?.[kind];
    if (!Array.isArray(stream)) throw new Error('Invalid feed response');
    if (kind === 'events') return stream.map(mapFeedEvent);

    const postsData = stream;
    const posts: FeedPost[] = postsData.map((p: any) => ({
      id: p.id,
      clubId: p.club?.id ?? p.clubId ?? '',
      clubName: p.club?.name ?? '',
      clubImage: p.club?.image ?? '',
      author: p.author?.username ?? p.author ?? 'Unknown',
      authorAvatar: p.author?.avatar ?? '',
      content: p.content,
      likes: p.likes ?? 0,
      liked: p.liked ?? p.likedByUser ?? p.likedByMe ?? false,
      comments: p.comments ?? 0,
      time: p.time,
      picture: p.picture ?? p.photo,
      commentsList: (p.commentsList ?? []).map((c: any) => ({
        id: c.id,
        author: {
          id: c.author?.id ?? c.authorId ?? c.userId ?? '',
          username: c.author?.username ?? c.author ?? 'Unknown',
          avatar: c.author?.avatar ?? c.avatar ?? '',
        },
        content: c.content ?? '',
        time: c.time ?? c.createdAt ?? '',
        likes: c.likes ?? 0,
        liked: c.liked ?? c.likedByUser ?? c.likedByMe ?? false,
      })),
    }));

    return posts;
  }

  async getEventSummary(id: string, signal?: AbortSignal): Promise<FeedEventItem> {
    return mapFeedEvent(await this.api.request('/events/' + encodeURIComponent(id), { signal }));
  }

  /** Create a new post in the feed. */
  async addPost(post: Omit<FeedPost, 'id'>): Promise<FeedPost> {
    const payload = this.buildPayload(post);
    return this.api.request<FeedPost>('/feed', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /** Add a comment to a feed post. */
  async addComment(postId: string, comment: Omit<Comment, 'id'>) {
    return this.api.request<Comment>(`/feed/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(comment),
    });
  }
}

export function mapFeedEvent(e: any): FeedEventItem {
  return {
    type: 'event',
    id: String(e.id),
    clubId: String(e.clubId ?? e.club?.id ?? ''),
    clubName: e.club?.name ?? '',
    clubImage: e.club?.avatar ?? e.club?.image ?? '',
    title: e.title,
    date: e.date ?? null,
    time: e.time ?? null,
    location: e.location,
    description: e.description,
    status: e.status ?? 'SCHEDULED',
    visibility: e.visibility ?? 'PRIVATE',
    capacity: e.capacity ?? null,
    joinedCount: e.attendeesCount ?? e.joinedCount ?? 0,
  };
}

export const feedService = new FeedService();
