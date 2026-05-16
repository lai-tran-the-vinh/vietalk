import { Flex, Skeleton } from 'antd';
import { memo } from 'react';

interface SearchResultSkeletonProps {
  /** Số hàng skeleton hiển thị */
  rows?: number;
  /** Kích thước avatar skeleton */
  avatarSize?: number;
}

const SearchResultSkeleton = ({ rows = 3, avatarSize = 40 }: SearchResultSkeletonProps) => (
  <div className="flex flex-col gap-10 p-10">
    {Array.from({ length: rows }).map((_, i) => (
      <Flex key={i} gap={12} align="flex-start">
        <Skeleton.Avatar active size={avatarSize} shape="circle" className="mt-2!" />
        <div className="flex flex-col gap-4 flex-1">
          <Skeleton.Input active style={{ width: '45%', height: 13, minWidth: 0 }} size="small" />
          <Skeleton.Input active style={{ width: '85%', height: 12, minWidth: 0 }} size="small" />
        </div>
      </Flex>
    ))}
  </div>
);

export default memo(SearchResultSkeleton);
