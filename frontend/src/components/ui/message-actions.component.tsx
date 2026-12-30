import React, { useMemo, useState } from 'react';
import { Dropdown, Popover, Tooltip, type MenuProps } from 'antd';
import { Copy, Ellipsis, Heart, Reply, Trash2, Undo2 } from 'lucide-react';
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
  isActive: boolean;
  onReply: (message: MessageInterface) => void;
  onRecall: (messageId: string) => void;
  onDeleteForMe: (messageId: string) => void;
}

export const MessageActionBar: React.FC<MessageActionBarProps> = ({
  message,
  isMe,
  isActive,
  onReply,
  onRecall,
  onDeleteForMe,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTooltipOpen, setMenuTooltipOpen] = useState(false);

  const isRecalled = Boolean(message.isRecalled);
  const isSending =
    message.status === 'sending' ||
    message.status === 'uploading' ||
    message.status === 'compressing';

  const menuItems: MenuProps['items'] = useMemo(() => {
    const items: MenuProps['items'] = [];

    if (!isRecalled && message.content?.trim()) {
      items.push({
        key: 'copy',
        icon: <Copy size={16} strokeWidth={1.9} className="text-[#374151]" />,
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
        icon: <Undo2 size={16} strokeWidth={1.9} className="text-[#374151]" />,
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
        icon: <Trash2 size={16} strokeWidth={1.9} />,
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

  const alwaysVisible = isActive || menuOpen;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-5 self-center shrink-0 transition-opacity duration-150 ${
        isMe ? 'mr-8 flex-row-reverse' : 'ml-8'
      } ${alwaysVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto'}`}
    >
      {!isRecalled && (
        <Tooltip title="Trả lời" mouseEnterDelay={0.35}>
          <button
            type="button"
            onClick={() => onReply(message)}
            className="w-26 h-26 rounded-full bg-white border border-[#CBD5E1] hover:border-primary/50 text-[#4B5563] hover:text-primary flex items-center justify-center cursor-pointer transition-colors"
          >
            <Reply size={14} strokeWidth={1.65} />
          </button>
        </Tooltip>
      )}

      {menuItems.length > 0 && (
        <Dropdown
          open={menuOpen}
          onOpenChange={(next) => {
            setMenuOpen(next);
            if (next) setMenuTooltipOpen(false);
          }}
          menu={{ items: menuItems }}
          trigger={['click']}
          placement={isMe ? 'bottomRight' : 'bottomLeft'}
        >
          <Tooltip
            title="Thêm"
            mouseEnterDelay={0.35}
            open={!menuOpen && menuTooltipOpen}
            onOpenChange={(next) => setMenuTooltipOpen(!menuOpen && next)}
          >
            <button
              type="button"
              className={`w-26 h-26 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                menuOpen
                  ? 'bg-white border-primary/50 text-primary'
                  : 'bg-white border-[#CBD5E1] hover:border-primary/50 text-[#4B5563] hover:text-primary'
              }`}
            >
              <Ellipsis size={15} strokeWidth={1.65} />
            </button>
          </Tooltip>
        </Dropdown>
      )}
    </div>
  );
};

interface MessageReactionTriggerProps {
  message: MessageInterface;
  isMe: boolean;
  currentUserId?: string;
  isActive: boolean;
  onReact: (messageId: string, emoji: string) => void;
}

export const MessageReactionTrigger: React.FC<MessageReactionTriggerProps> = ({
  message,
  isMe,
  currentUserId,
  isActive,
  onReact,
}) => {
  const [open, setOpen] = useState(false);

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

  if (isRecalled || isSending || message.type === 'call') return null;

  const visible = isActive || open;

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="hover"
      mouseEnterDelay={0.15}
      mouseLeaveDelay={0.2}
      placement={isMe ? 'topRight' : 'topLeft'}
      arrow={false}
      styles={{ container: { padding: '4px 6px', borderRadius: 999 } }}
      content={
        <div
          className="flex items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {QUICK_REACTIONS.map((emoji) => {
            const selected = myEmoji === emoji;
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact(message._id, emoji);
                  setOpen(false);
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
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onReact(message._id, myEmoji || '❤️');
          setOpen(false);
        }}
        className={`w-22 h-22 rounded-full bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#94A3B8] text-[#5C6672] hover:text-[#18202A] flex items-center justify-center cursor-pointer transition-colors duration-150 ${
          visible
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto'
        }`}
        aria-label="Thả cảm xúc"
      >
        <Heart size={11.5} strokeWidth={2} />
      </button>
    </Popover>
  );
};

interface MessageReactionPillsProps {
  messageId: string;
  reactions?: MessageReaction[];
  currentUserId?: string;
  participants?: ParticipantInterface[];
  onReact: (messageId: string, emoji: string) => void;
}

export const MessageReactionPills: React.FC<MessageReactionPillsProps> = ({
  messageId,
  reactions,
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
        className={`relative z-10 inline-flex items-center gap-3 px-7 py-2 rounded-full bg-white border shadow-[0_1px_2px_rgba(0,0,0,0.1)] cursor-pointer transition-colors select-none w-fit ${
          summary.myEmoji
            ? 'border-primary/40 bg-primary/10'
            : 'border-black/8 hover:border-gray-300'
        }`}
      >
        <span className="flex items-center -space-x-1 text-[13px] leading-none">
          {summary.topEmojis.map((emoji) => (
            <span key={emoji}>{emoji}</span>
          ))}
        </span>
        {summary.total > 1 && (
          <span className="text-[11px] font-medium text-[#374151] tabular-nums leading-none">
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
      className={`flex items-center gap-8 px-8 py-6 mb-6 rounded-md border-l-[2.5px] cursor-pointer transition-colors max-w-full min-w-120 ${
        isMeBubble
          ? 'bg-white/15 hover:bg-white/22 border-white/90'
          : 'bg-gray-100/90 hover:bg-gray-200/70 border-primary'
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
        <div
          className={`text-[12px] font-medium truncate leading-snug ${
            isMeBubble ? 'text-white' : 'text-[#18202A]'
          }`}
        >
          {senderName}
        </div>
        <div
          className={`text-[12px] font-normal truncate leading-snug mt-1 ${
            isMeBubble ? 'text-white/90' : 'text-[#4B5563]'
          }`}
        >
          {previewText}
        </div>
      </div>
    </div>
  );
};
