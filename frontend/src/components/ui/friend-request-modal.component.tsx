import React, { useState } from 'react';
import {
    Modal,
    Input,
    Button,
    List,
    message,
    Typography,
    Image,
    Skeleton,
} from 'antd';
import UserService, { type UserSearchItem } from '@/services/user.service';
import FriendService from '@/services/friend.service';

interface FriendRequestModalProps {
    open: boolean;
    onClose: () => void;
}

enum FriendRequestStatus {
    NONE = 'none',
    FRIEND = 'friend',
    SENT = 'sent',
    RECEIVED = 'received',
}

const FriendRequestModal: React.FC<FriendRequestModalProps> = ({
    open,
    onClose,
}) => {
    const [keyword, setKeyword] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);
    const [users, setUsers] = useState<UserSearchItem[]>([]);
    const [hasSearched, setHasSearched] = useState(false);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

    const handleSearch = async () => {
        if (!keyword.trim()) return;

        setLoading(true);
        setHasSearched(true);

        try {
            const res = await UserService.searchUsers(keyword);
            setUsers(res.data);
        } catch (err: any) {
            message.error(err?.response?.data?.message || 'Lỗi tìm kiếm');
        } finally {
            setLoading(false);
        }
    };

    // Helper
    const updateUserStatus = (id: string, status: FriendRequestStatus) => {
        setUsers(prev =>
            prev.map(u => (u._id === id ? { ...u, status } : u))
        );
    };

    const handleAction = async (user: any) => {
        try {
            setActionLoadingId(user._id);

            switch (user.status) {
                case FriendRequestStatus.NONE:
                    await FriendService.sendFriendRequest({ to: user._id });
                    message.success("Đã gửi lời mời");
                    updateUserStatus(user._id, FriendRequestStatus.SENT);
                    break;

                case FriendRequestStatus.SENT:
                    await FriendService.cancelRequest(user._id);
                    message.success("Đã hủy lời mời");
                    updateUserStatus(user._id, FriendRequestStatus.NONE);
                    break;

                case FriendRequestStatus.RECEIVED:
                    await FriendService.acceptRequest(user._id);
                    message.success("Đã trở thành bạn bè");
                    updateUserStatus(user._id, FriendRequestStatus.FRIEND);
                    break;

                case FriendRequestStatus.FRIEND:
                    await FriendService.removeFriend(user._id);
                    message.success("Đã hủy kết bạn");
                    updateUserStatus(user._id, FriendRequestStatus.NONE);
                    break;
            }
        } catch (err: any) {
            message.error(err?.response?.data?.message || "Lỗi thao tác");
        } finally {
            setActionLoadingId(null);
        }
    };

    return (
        <Modal
            centered
            title={
                <Typography.Text className="text-lg! font-medium!">
                    Thêm bạn
                </Typography.Text>
            }
            open={open}
            onCancel={onClose}
            footer={null}
        >
            <div className="flex gap-8 my-20">
                <Input
                    placeholder="Nhập tên người dùng"
                    allowClear
                    onClear={() => {
                        setUsers([]);
                        setKeyword('');
                        setHasSearched(false);
                    }}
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
                <Button
                    type="primary"
                    onClick={handleSearch}
                    loading={loading}
                    disabled={loading || !keyword.trim()}
                    className="shadow-none! px-20! h-40!"
                >
                    Tìm kiếm
                </Button>
            </div>

            {/* Skeleton loading */}
            {hasSearched && loading && (
                <List
                    dataSource={[1, 2, 3]}
                    renderItem={() => (
                        <List.Item
                            actions={[
                                <Skeleton.Button
                                    key="btn"
                                    active
                                    size="small"
                                    style={{ width: 80 }}
                                />,
                            ]}
                        >
                            <List.Item.Meta
                                avatar={<Skeleton.Avatar active size="large" />}
                                title={
                                    <Skeleton.Input
                                        active
                                        size="small"
                                        style={{ width: 120 }}
                                    />
                                }
                                description={
                                    <Skeleton.Input
                                        active
                                        size="small"
                                        style={{ width: 180 }}
                                    />
                                }
                            />
                        </List.Item>
                    )}
                />
            )}

            {hasSearched && !loading && (
                <List<any>
                    bordered
                    dataSource={users}
                    locale={{
                        emptyText: (
                            <div className="flex flex-col w-full h-full justify-center items-center">
                                <Image
                                    src="/empty.svg"
                                    preview={false}
                                    alt="No conversation"
                                    width={150}
                                />
                                <Typography.Text className="text-[16px]! text-primary! font-medium!">
                                    Không tìm thấy người dùng
                                </Typography.Text>
                                <Typography.Text className="text-gray-700! text-sm!">
                                    Rất tiếc, không có người dùng nào phù hợp
                                    với từ khóa của bạn
                                </Typography.Text>
                            </div>
                        ),
                    }}
                    renderItem={(user) => (
                        <List.Item
                            actions={[
                                <Button
                                    key={user._id}
                                    loading={actionLoadingId === user._id}
                                    type={user.status === 'none' ? 'primary' : 'default'}
                                    danger={user.status === 'friend'}
                                    onClick={() => handleAction(user)}
                                >
                                    {user.status === 'none' && 'Kết bạn'}
                                    {user.status === 'sent' && 'Hủy lời mời'}
                                    {user.status === 'received' && 'Chấp nhận'}
                                    {user.status === 'friend' && 'Hủy kết bạn'}
                                </Button>
                            ]}
                        >
                            {user.username}
                        </List.Item>
                    )}
                />
            )}

            {!hasSearched && (
                <div className="flex flex-col w-full h-full justify-center items-center">
                    <Image
                        src="/add-friend.svg"
                        preview={false}
                        alt="No conversation"
                        width={150}
                        className="my-16!"
                    />
                    <Typography.Text className="text-[16px]! text-primary! font-medium!">
                        Kết nối thêm nhiều bạn mới
                    </Typography.Text>
                    <Typography.Text className="text-gray-700! text-sm!">
                        Hãy tìm bạn bè bằng cách nhập tên người dùng
                    </Typography.Text>
                </div>
            )}
        </Modal>
    );
};

export default FriendRequestModal;
