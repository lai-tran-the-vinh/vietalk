import React, { useState } from "react";
import { Modal, Input, Button, List, message, Typography, Image, Skeleton } from "antd";

// Mock data
const mockUsers: any[] = [
  { _id: '1', username: "vinh123", isFriend: false },
  { _id: '2', username: "vietdev", isFriend: true },
  { _id: '3', username: "nguyena", isFriend: false },
];

interface FriendRequestModalProps {
  open: boolean;
  onClose: () => void;
}

const FriendRequestModal: React.FC<FriendRequestModalProps> = ({
  open,
  onClose,
}) => {
  const [keyword, setKeyword] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [users, setUsers] = useState<any[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = (): void => {
    setLoading(true);
    setHasSearched(true);

    setTimeout(() => {
      const result = mockUsers.filter((u) =>
        u.username.toLowerCase().includes(keyword.toLowerCase())
      );
      setUsers(result);
      setLoading(false);
    }, 500);
  };

  const toggleFriend = (id: number): void => {
    const newUsers = users.map((u) => {
      if (u.id === id) {
        message.success(
          u.isFriend ? "Đã hủy kết bạn" : "Đã gửi lời mời kết bạn"
        );
        return { ...u, isFriend: !u.isFriend };
      }
      return u;
    });
    setUsers(newUsers);
  };

  return (
    <Modal
      centered
      title={<Typography.Text className="text-lg! font-medium!">Thêm bạn</Typography.Text>}
      open={open}
      onCancel={onClose}
      footer={null}
    >
      <div className="flex gap-8 my-20">
        <Input
          placeholder="Nhập tên người dùng"
          allowClear
          onClear={() => { setUsers([]); setKeyword(''); setHasSearched(false); }}
          value={keyword}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            setKeyword(value);

            if (!value.trim()) {
              setHasSearched(false);
              setUsers([]);
            }
          }}
          onPressEnter={handleSearch}
        />
        <Button type="primary" onClick={handleSearch} loading={loading} disabled={loading || !keyword.trim()} className="shadow-none! px-20! h-40!">
          Tìm kiếm
        </Button>
      </div>

      {hasSearched && loading && <List
        dataSource={[1, 2]}
        renderItem={() => <List.Item
          actions={[
            <Skeleton.Button key="btn" active size="small" style={{ width: 80 }} />,
          ]}
        >
          <List.Item.Meta
            avatar={<Skeleton.Avatar active size="large" />}
            title={<Skeleton.Input active size="small" style={{ width: 120 }} />}
            description={
              <Skeleton.Input active size="small" style={{ width: 180 }} />
            }
          />
        </List.Item>}
      />}

      {hasSearched && !loading && <List<any>
        bordered
        dataSource={users}
        locale={{
          emptyText: (<div className='flex flex-col w-full h-full justify-center items-center'>
            <Image src='/empty.svg' preview={false} alt='No conversation' width={150} />
            <Typography.Text className='text-[16px]! text-primary! font-medium!'>Không tìm thấy người dùng</Typography.Text>
            <Typography.Text className='text-gray-700! text-sm!'>Rất tiếc, không có người dùng nào phù hợp với từ khóa của bạn</Typography.Text>
          </div>)
        }}
        renderItem={(user) => (
          <List.Item
            actions={[
              <Button
                key={user._id}
                type={user.isFriend ? "default" : "primary"}
                danger={user.isFriend}
                onClick={() => toggleFriend(user.id)}
              >
                {user.isFriend ? "Hủy kết bạn" : "Kết bạn"}
              </Button>,
            ]}
          >
            {user.username}
          </List.Item>
        )}
      />}

      {!hasSearched &&
        <div className='flex flex-col w-full h-full justify-center items-center'>
          <Image src='/add-friend.svg' preview={false} alt='No conversation' width={150} className="my-16!" />
          <Typography.Text className='text-[16px]! text-primary! font-medium!'>Kết nối thêm nhiều bạn mới</Typography.Text>
          <Typography.Text className='text-gray-700! text-sm!'>Hãy tìm bạn bè bằng cách nhập tên người dùng</Typography.Text>
        </div>}

    </Modal>
  );
};

export default FriendRequestModal;