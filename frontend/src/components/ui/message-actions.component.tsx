import React, { useMemo, useState } from 'react';
import { Dropdown, Popover, Tooltip, type MenuProps } from 'antd';
import {
  CopyOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  SmileOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { CornerUpLeft } from 'lucide-react';
import { QUICK_REACTIONS } from '@/interfaces/chat.interface';
import type {
  MessageInterface,
  MessageReaction,
  ReplyToMessage,
} from '@/interfaces/message.interface';
import type { ParticipantInterface } from '@/interfaces/conversation.interface';
import useMessageStore from '@/stores/message.store';

const getMessagePreviewText = (msg: {
  type?: string;
  content?: string;
  fileName?: string;
}): string => {
  if (msg.content?.trim()) return msg.content.trim();
  if (msg.type === 'image') return '[Hình ảnh]';
  if (msg.type === 'video') return '[Video]';
  if (msg.type === 'voice') return '[Tin nhắn thoại]';
  if (msg.type === 'sticker') return '[Sticker]';
  if (msg.type === 'file') return `[Tập tin] ${msg.fileName || ''}`.trim();
  if (msg.type === 'call') return '[Cuộc gọi]';
  return 'Tin nhắn';
};

interface MessageActionBarProps {
  message: MessageInterface;
  isMe: boolean;
  currentUserId?: string;
  isActive: boolean;
  onReply: (message: MessageInterface) => void;
  onReact: (messageId: string, emoji: string) => void;
  onRecall: (messageId: string) => void;
  onDeleteForMe: (messageId: string) => void;
}

export const MessageActionBar: React.FC<MessageActionBarProps> = ({
  message,
  isMe,
  currentUserId,
  isActive,
  onReply,
  onReact,
  onRecall,
  onDeleteForMe,
}) => {
  const [reactionOpen, setReactionOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isRecalled = Boolean(message.isRecalled);
  const isSending =
    message.status === 'sending' ||
    message.status === 'uploading' ||
    message.status === 'compressing';

  const myEmoji = useMemo(
    () =>
      (message.reactions || []).find((r) => String(r.userId) === String(currentUserId))?.emoji ||
      null,
    [message.reactions, currentUserId],
  );

  const menuItems: MenuProps['items'] = useMemo(() => {
    const items: MenuProps['items'] = [];

    if (!isRecalled && message.content?.trim()) {
      items.push({
        key: 'copy',
        icon: <CopyOutlined />,
        label: 'Sao chép',
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(message.content || '');
            useMessageStore.getState().success('Đã sao chép tin nhắn');
          } catch {
            useMessageStore.getState().error('Không thể sao chép');
          }
        },
      });
    }

    if (isMe && !isRecalled && !isSending) {
      items.push({
        key: 'recall',
        icon: <UndoOutlined />,
        label: 'Thu hồi',
        danger: true,
        onClick: () => {
          onRecall(message._id);
          useMessageStore.getState().success('Đã thu hồi tin nhắn');
        },
      });
    }

    if (!isSending) {
      items.push({
        key: 'delete-me',
        icon: <DeleteOutlined />,
        label: 'Xóa ở phía tôi',
        onClick: () => {
          onDeleteForMe(message._id);
          useMessageStore.getState().success('Đã xóa tin nhắn ở phía bạn');
        },
      });
    }

    return items;
  }, [isRecalled, isMe, isSending, message._id, message.content, onRecall, onDeleteForMe]);

  if (isSending || message.type === 'call') return null;

  const alwaysVisible = isActive || reactionOpen || menuOpen;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-4 self-center shrink-0 transition-opacity duration-150 ${
        isMe ? 'mr-6 flex-row-reverse' : 'ml-6'
      } ${alwaysVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto'}`}
    >
      {!isRecalled && (
        <>
          <Tooltip title="Trả lời" mouseEnterDelay={0.35}>
            <button
              type="button"
              onClick={() => onReply(message)}
              className="w-26 h-26 rounded-full bg-white/95 hover:bg-white text-gray-500 hover:text-gray-800 border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <CornerUpLeft size={13} strokeWidth={2} />
            </button>
          </Tooltip>

          <Popover
            open={reactionOpen}
            onOpenChange={setReactionOpen}
            trigger="click"
            placement="top"
            arrow={false}
            styles={{ container: { padding: '4px 6px', borderRadius: 999 } }}
            content={
              <div className="flex items-center gap-2">
                {QUICK_REACTIONS.map((emoji) => {
                  const selected = myEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        onReact(message._id, emoji);
                        setReactionOpen(false);
                      }}
                      className={`w-30 h-30 rounded-full flex items-center justify-center text-[18px] leading-none cursor-pointer transition-transform hover:scale-125 ${
                        selected ? 'bg-primary/15 ring-1 ring-primary/35' : 'hover:bg-gray-100'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            }
          >
            <Tooltip title="Bày tỏ cảm xúc" mouseEnterDelay={0.35}>
              <button
                type="button"
                className="w-26 h-26 rounded-full bg-white/95 hover:bg-white text-gray-500 hover:text-gray-800 border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] flex items-center justify-center cursor-pointer transition-colors"
              >
                <SmileOutlined style={{ fontSize: 13 }} />
              </button>
            </Tooltip>
          </Popover>
        </>
      )}

      {menuItems.length > 0 && (
        <Dropdown
          open={menuOpen}
          onOpenChange={setMenuOpen}
          menu={{ items: menuItems }}
          trigger={['click']}
          placement={isMe ? 'bottomRight' : 'bottomLeft'}
        >
          <Tooltip title="Thêm" mouseEnterDelay={0.35}>
            <button
              type="button"
              className="w-26 h-26 rounded-full bg-white/95 hover:bg-white text-gray-500 hover:text-gray-800 border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.08)] flex items-center justify-center cursor-pointer transition-colors"
            >
              <EllipsisOutlined style={{ fontSize: 14 }} />
            </button>
          </Tooltip>
        </Dropdown>
      )}
    </div>
  );
};

interface MessageReactionPillsProps {
  messageId: string;
  reactions?: MessageReaction[];
  isMe: boolean;
  currentUserId?: string;
  participants?: ParticipantInterface[];
  onReact: (messageId: string, emoji: string) => void;
}

export const MessageReactionPills: React.FC<MessageReactionPillsProps> = ({
  messageId,
  reactions,
  isMe,
  currentUserId,
  participants = [],
  onReact,
}) => {
  const summary = useMemo(() => {
    if (!reactions || reactions.length === 0) return null;
    const countMap = new Map<string, number>();
    let myEmoji: string | null = null;

    for (const r of reactions) {
      countMap.set(r.emoji, (countMap.get(r.emoji) || 0) + 1);
      if (String(r.userId) === String(currentUserId)) {
        myEmoji = r.emoji;
      }
    }

    const sortedEmojis = Array.from(countMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([emoji]) => emoji);

    const tooltipLines = reactions.map((r) => {
      if (String(r.userId) === String(currentUserId)) return `Bạn ${r.emoji}`;
      const member = participants.find((p) => String(p._id) === String(r.userId));
      return `${member?.displayName || 'Người dùng'} ${r.emoji}`;
    });

    return {
      topEmojis: sortedEmojis.slice(0, 3),
      total: reactions.length,
      myEmoji,
      tooltipText: tooltipLines.join(', '),
    };
  }, [reactions, currentUserId, participants]);

  if (!summary) return null;

  return (
    <Tooltip title={summary.tooltipText} mouseEnterDelay={0.25}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReact(messageId, summary.myEmoji || summary.topEmojis[0]);
        }}
        className={`relative z-10 -mt-9 inline-flex items-center gap-3 px-7 py-2 rounded-full bg-white border shadow-[0_1px_2px_rgba(0,0,0,0.1)] cursor-pointer transition-colors select-none w-fit ${
          isMe ? 'self-end mr-6' : 'self-start ml-6'
        } ${
          summary.myEmoji
            ? 'border-primary/40 bg-[#F4FBF9]'
            : 'border-black/[0.08] hover:border-gray-300'
        }`}
      >
        <span className="flex items-center -space-x-1 text-[13px] leading-none">
          {summary.topEmojis.map((emoji) => (
            <span key={emoji}>{emoji}</span>
          ))}
        </span>
        {summary.total > 1 && (
          <span className="text-[11px] font-medium text-gray-600 tabular-nums leading-none">
            {summary.total}
          </span>
        )}
      </button>
    </Tooltip>
  );
};

interface QuotedReplyBlockProps {
  replyTo: ReplyToMessage;
  isMeBubble: boolean;
  currentUserId?: string;
  participants?: ParticipantInterface[];
  onJumpToMessage: (messageId: string) => void;
}

export const QuotedReplyBlock: React.FC<QuotedReplyBlockProps> = ({
  replyTo,
  isMeBubble,
  currentUserId,
  participants = [],
  onJumpToMessage,
}) => {
  const senderName = useMemo(() => {
    if (String(replyTo.senderId) === String(currentUserId)) return 'Bạn';
    const found = participants.find((p) => String(p._id) === String(replyTo.senderId));
    return found?.displayName || 'Người dùng';
  }, [replyTo.senderId, currentUserId, participants]);

  const previewText = getMessagePreviewText(replyTo);
  const showThumb = (replyTo.type === 'image' || replyTo.type === 'sticker') && replyTo.fileUrl;

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onJumpToMessage(replyTo.messageId);
      }}
      className={`flex items-center gap-8 px-8 py-6 mb-6 rounded-md border-l-[2.5px] border-primary cursor-pointer transition-colors max-w-full min-w-120 ${
        isMeBubble
          ? 'bg-primary/[0.08] hover:bg-primary/[0.13]'
          : 'bg-gray-100/90 hover:bg-gray-200/70'
      }`}
    >
      {showThumb && (
        <img
          src={replyTo.fileUrl}
          alt="Trích dẫn"
          className="w-32 h-32 rounded-sm object-cover shrink-0 bg-white/70"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold text-[#111827] truncate leading-snug">
          {senderName}
        </div>
        <div className="text-[12px] text-[#6B7280] truncate leading-snug mt-1">
          {previewText}
        </div>
      </div>
    </div>
  );
};
