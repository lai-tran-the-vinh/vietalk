import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Flex, Input, type InputRef } from 'antd';
import { ArrowLeft, Search } from 'lucide-react';
import {
  GlobalSearchResults,
  SearchEmptyState,
} from '@/components/ui/sidebar-search.component';
import { SEARCH_TABS, useGlobalSearch } from '@/hooks/use-global-search.hook';

const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const inputRef = useRef<InputRef>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const {
    searchUsers,
    searchGroups,
    searchMessages,
    combinedContacts,
    searching,
    searchTab,
    setSearchTab,
    isSearching,
  } = useGlobalSearch(searchQuery);

  // Trang /search chỉ dành cho giao diện Mobile; trên PC tìm kiếm tích hợp ngay trên Sidebar
  useEffect(() => {
    const redirectOnDesktop = () => {
      if (window.innerWidth >= 768) {
        navigate('/chat', { replace: true });
      }
    };
    redirectOnDesktop();
    window.addEventListener('resize', redirectOnDesktop);
    return () => window.removeEventListener('resize', redirectOnDesktop);
  }, [navigate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      {/* Thanh header màu primary chứa ô tìm kiếm riêng trên Mobile */}
      <Flex vertical className="shrink-0">
        <Flex align="center" gap={6} className="h-56 px-10! bg-primary">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Quay lại"
            className="w-34 h-34 rounded-lg flex items-center justify-center text-white hover:bg-white/15 cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft size={20} strokeWidth={1.65} />
          </button>
          <Input
            ref={inputRef}
            placeholder="Tìm kiếm bạn bè, nhóm, tin nhắn..."
            prefix={
              <Search
                size={15.5}
                strokeWidth={1.65}
                className="text-[#4B5563] group-focus-within:text-primary transition-colors"
              />
            }
            className="group flex-1! min-w-0! h-36! px-13! rounded-full! bg-white! border! border-transparent! shadow-none! focus-within:shadow-none! transition-all! [&_.ant-input-prefix]:mr-7! [&_.ant-input]:bg-transparent! [&_.ant-input]:text-[13.5px]! [&_.ant-input]:font-[450]! [&_.ant-input]:text-[#18202A]! [&_.ant-input::placeholder]:text-[#5C6672]! [&_.ant-input::placeholder]:font-[450]! [&_.ant-input-clear-icon]:text-[#5C6672]!"
            allowClear
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-white hover:text-white/85 font-medium text-[13.5px] shrink-0 px-4 cursor-pointer transition-colors"
            >
              Hủy
            </button>
          )}
        </Flex>

        {/* Sub-tabs khi đang tìm kiếm */}
        {isSearching && (
          <Flex
            gap={18}
            className="px-14! pt-8! bg-white border-b border-[#E5E7EB] overflow-x-auto scrollbar-hide"
          >
            {SEARCH_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`cursor-pointer pb-7 border-b-2 shrink-0 text-[13.5px] transition-colors ${
                  searchTab === tab.key
                    ? 'border-primary text-primary font-medium'
                    : 'border-transparent text-[#4B5563] font-[450] hover:text-[#18202A]'
                }`}
                onClick={() => setSearchTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </Flex>
        )}
      </Flex>

      {/* Nội dung kết quả hoặc trạng thái chờ tìm kiếm */}
      {isSearching ? (
        <GlobalSearchResults
          searchQuery={searchQuery}
          searchTab={searchTab}
          setSearchTab={setSearchTab}
          searching={searching}
          searchUsers={searchUsers}
          searchGroups={searchGroups}
          searchMessages={searchMessages}
          combinedContacts={combinedContacts}
        />
      ) : (
        <SearchEmptyState
          imageSrc="/search-empty.svg"
          title="Tìm kiếm nhanh"
          text="Nhập tên người dùng, nhóm hoặc nội dung tin nhắn để tìm kiếm"
        />
      )}
    </div>
  );
};

export default SearchPage;
