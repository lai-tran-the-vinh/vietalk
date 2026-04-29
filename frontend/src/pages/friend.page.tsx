import { useEffect, useState } from 'react';
import {
    Typography,
    List,
    Button,
    Empty,
    Skeleton,
    Flex,
    Dropdown,
    Image,
} from 'antd';
import Avatar from 'react-avatar';
import { MoreOutlined } from '@ant-design/icons';
import FriendService from '@/services/friend.service';
import useMessageStore from '@/stores/message.store';
import useChatStore from '@/stores/chat.store';
import { useNavigate } from 'react-router';

type TabType = 'friends-list' | 'sent-requests' | 'received-requests';

interface Friend {
    _id: string;
    displayName?: string;
    username?: string;
    avatarUrl?: string;
}

interface FriendRequest {
    _id: string;
    from?: Friend;
    to?: Friend;
}

const Friend: React.FC = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<TabType>('friends-list');
    const [friendsList, setFriendsList] = useState<Friend[]>([]);
    const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
    const [receivedRequests, setReceivedRequests] = useState<FriendRequest[]>(
        []
    );
    const [loading, setLoading] = useState(false);
    const messageApi = useMessageStore((store) => store.messageApi);
    const openOrCreateDirectConversation = useChatStore(
        (store) => store.openOrCreateDirectConversation
    );

    const fetchData = async () => {
        try {
            setLoading(true);
            const [friendsRes, requestsRes] = await Promise.all([
                FriendService.getAllFriends(),
                FriendService.getAllRequests(),
            ]);

            setFriendsList(friendsRes.friends);
            setSentRequests(requestsRes.sent);
            setReceivedRequests(requestsRes.received);
        } catch (error) {
            console.error('Lỗi khi lấy dữ liệu:', error);
            messageApi?.error('Không thể tải dữ liệu');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleRemoveFriend = async (userId: string) => {
        try {
            await FriendService.removeFriend(userId);
            messageApi?.success('Đã hủy kết bạn');
            fetchData();
        } catch (error) {
            console.error('Lỗi khi hủy kết bạn:', error);
            messageApi?.error('Không thể hủy kết bạn');
        }
    };

    const handleCancelRequest = async (requestId: string) => {
        try {
            await FriendService.cancelRequest(requestId);
            messageApi?.success('Đã hủy lời mời');
            fetchData();
        } catch (error) {
            console.error('Lỗi khi hủy lời mời:', error);
            messageApi?.error('Không thể hủy lời mời');
        }
    };

    const handleAcceptRequest = async (requestId: string) => {
        try {
            await FriendService.acceptRequest(requestId);
            messageApi?.success('Đã chấp nhận lời mời');
            fetchData();
        } catch (error) {
            console.error('Lỗi khi chấp nhận lời mời:', error);
            messageApi?.error('Không thể chấp nhận lời mời');
        }
    };

    const handleDeclineRequest = async (requestId: string) => {
        try {
            await FriendService.declineRequest(requestId);
            messageApi?.success('Đã từ chối lời mời');
            fetchData();
        } catch (error) {
            console.error('Lỗi khi từ chối lời mời:', error);
            messageApi?.error('Không thể từ chối lời mời');
        }
    };

    const SkeletonLoader = () => (
        <div className="flex flex-col gap-12 mt-10">
            {[1, 2, 3, 4, 5].map((i) => (
                <div
                    key={i}
                    className="flex items-center justify-between py-12 border-b border-gray-50"
                >
                    <div className="flex items-center gap-12 flex-1">
                        <Skeleton.Avatar active size={44} shape="circle" />
                        <div className="flex flex-col gap-4">
                            <Skeleton.Input
                                active
                                style={{ width: 120, height: 18 }}
                                size="small"
                            />
                            <Skeleton.Input
                                active
                                style={{ width: 80, height: 14 }}
                                size="small"
                            />
                        </div>
                    </div>
                    <Skeleton.Button
                        active
                        size="small"
                        style={{ width: 32, height: 32 }}
                        className="rounded-lg! ml-auto"
                    />
                </div>
            ))}
        </div>
    );

    return (
        <div className="w-full h-full flex flex-col bg-white">
            <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
                <div className="flex flex-row md:flex-col gap-4 md:gap-10 border-b md:border-b-0 md:border-r border-gray-300 w-full md:w-300 py-10 md:py-30 px-4 md:px-10 overflow-x-auto scrollbar-hide shrink-0">
                    <Typography.Text
                        onClick={() => setActiveTab('friends-list')}
                        className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'friends-list' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                    >
                        Danh sách bạn bè
                    </Typography.Text>
                    <Typography.Text
                        onClick={() => setActiveTab('sent-requests')}
                        className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'sent-requests' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                    >
                        Lời mời đã gửi
                    </Typography.Text>
                    <Typography.Text
                        onClick={() => setActiveTab('received-requests')}
                        className={`cursor-pointer py-8 md:py-12 px-12 md:px-16 rounded-lg whitespace-nowrap text-sm md:text-base shrink-0 ${activeTab === 'received-requests' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                    >
                        Lời mời đã nhận
                    </Typography.Text>
                </div>

                <div className="flex-1 overflow-y-auto p-20">
                    {activeTab === 'friends-list' && (
                        <div>
                            <Typography.Title level={4}>
                                Danh sách bạn bè ({friendsList.length})
                            </Typography.Title>
                            {loading ? (
                                <SkeletonLoader />
                            ) : friendsList.length > 0 ? (
                                <List
                                    dataSource={friendsList}
                                    renderItem={(friend) => (
                                        <List.Item className="border-b pb-4 mb-4 items-center">
                                            <List.Item.Meta
                                                avatar={
                                                    <Avatar
                                                        name={
                                                            friend?.displayName
                                                        }
                                                        size="40"
                                                        round={true}
                                                        maxInitials={2}
                                                        src={friend?.avatarUrl}
                                                    />
                                                }
                                                title={
                                                    <Flex vertical>
                                                        <Typography.Text strong>
                                                            {friend.displayName}
                                                        </Typography.Text>
                                                        <Typography.Text>
                                                            {'@' +
                                                                friend.username}
                                                        </Typography.Text>
                                                    </Flex>
                                                }
                                            />
                                            <div className="hidden sm:flex gap-10">
                                                <Button
                                                    type="primary"
                                                    className="h-40! shadow-none!"
                                                    onClick={async () => {
                                                        try {
                                                            await openOrCreateDirectConversation(
                                                                friend._id
                                                            );
                                                            navigate('/chat');
                                                        } catch {
                                                            messageApi?.error(
                                                                'Không thể mở đoạn hội thoại'
                                                            );
                                                        }
                                                    }}
                                                >
                                                    Nhắn tin
                                                </Button>
                                                <Button
                                                    type="text"
                                                    danger
                                                    className="h-40!"
                                                    onClick={() =>
                                                        handleRemoveFriend(
                                                            friend._id
                                                        )
                                                    }
                                                >
                                                    Hủy kết bạn
                                                </Button>
                                            </div>
                                            <div className="sm:hidden flex">
                                                <Dropdown
                                                    menu={{
                                                        items: [
                                                            {
                                                                key: 'message',
                                                                label: 'Nhắn tin',
                                                                onClick:
                                                                    async () => {
                                                                        try {
                                                                            await openOrCreateDirectConversation(
                                                                                friend._id
                                                                            );
                                                                            navigate(
                                                                                '/chat'
                                                                            );
                                                                        } catch {
                                                                            messageApi?.error(
                                                                                'Không thể mở đoạn hội thoại'
                                                                            );
                                                                        }
                                                                    },
                                                            },
                                                            {
                                                                key: 'unfriend',
                                                                label: 'Hủy kết bạn',
                                                                danger: true,
                                                                onClick: () =>
                                                                    handleRemoveFriend(
                                                                        friend._id
                                                                    ),
                                                            },
                                                        ],
                                                    }}
                                                    trigger={['click']}
                                                >
                                                    <Button
                                                        type="text"
                                                        icon={
                                                            <MoreOutlined className="text-xl! text-gray-600!" />
                                                        }
                                                    />
                                                </Dropdown>
                                            </div>
                                        </List.Item>
                                    )}
                                />
                            ) : (
                                <Empty description="Chưa có bạn bè" />
                            )}
                        </div>
                    )}

                    {activeTab === 'sent-requests' && (
                        <div>
                            <Typography.Title level={4}>
                                Lời mời đã gửi ({sentRequests.length})
                            </Typography.Title>
                            {loading ? (
                                <SkeletonLoader />
                            ) : sentRequests.length > 0 ? (
                                <List
                                    dataSource={sentRequests}
                                    renderItem={(request) => (
                                        <List.Item className="border-b pb-4 mb-4 items-center">
                                            <List.Item.Meta
                                                avatar={
                                                    <Avatar
                                                        name={
                                                            request.to
                                                                ?.displayName
                                                        }
                                                        size="50"
                                                        round={true}
                                                        maxInitials={2}
                                                        src={
                                                            request.to
                                                                ?.avatarUrl
                                                        }
                                                    />
                                                }
                                                title={
                                                    <Typography.Text strong>
                                                        {
                                                            request.to
                                                                ?.displayName
                                                        }
                                                    </Typography.Text>
                                                }
                                            />
                                            <div className="hidden sm:flex gap-10">
                                                <Button
                                                    type="text"
                                                    danger
                                                    className="h-40!"
                                                    onClick={() =>
                                                        handleCancelRequest(
                                                            request._id
                                                        )
                                                    }
                                                >
                                                    Hủy lời mời
                                                </Button>
                                            </div>
                                            <div className="sm:hidden flex">
                                                <Dropdown
                                                    menu={{
                                                        items: [
                                                            {
                                                                key: 'cancel',
                                                                label: 'Hủy lời mời',
                                                                danger: true,
                                                                onClick: () =>
                                                                    handleCancelRequest(
                                                                        request._id
                                                                    ),
                                                            },
                                                        ],
                                                    }}
                                                    trigger={['click']}
                                                >
                                                    <Button
                                                        type="text"
                                                        icon={
                                                            <MoreOutlined className="text-xl! text-gray-600!" />
                                                        }
                                                    />
                                                </Dropdown>
                                            </div>
                                        </List.Item>
                                    )}
                                />
                            ) : (
                                <div className="flex flex-col w-full h-full justify-center items-center">
                                    <Image
                                        src="/empty.svg"
                                        preview={false}
                                        alt="No conversation"
                                        width={200}
                                        height={200}
                                    />
                                    <Typography.Text className="text-gray-700! text-[16px]!">
                                        Không có lời mời đã gửi
                                    </Typography.Text>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'received-requests' && (
                        <div>
                            <Typography.Title level={4}>
                                Lời mời đã nhận ({receivedRequests.length})
                            </Typography.Title>
                            {loading ? (
                                <SkeletonLoader />
                            ) : receivedRequests.length > 0 ? (
                                <List
                                    dataSource={receivedRequests}
                                    renderItem={(request) => (
                                        <List.Item className="border-b pb-4 mb-4 items-center">
                                            <List.Item.Meta
                                                avatar={
                                                    <Avatar
                                                        name={
                                                            request.from
                                                                ?.displayName
                                                        }
                                                        size="50"
                                                        round={true}
                                                        maxInitials={2}
                                                        src={
                                                            request.from
                                                                ?.avatarUrl
                                                        }
                                                    />
                                                }
                                                title={
                                                    <Typography.Text strong>
                                                        {
                                                            request.from
                                                                ?.displayName
                                                        }
                                                    </Typography.Text>
                                                }
                                            />
                                            <div className="hidden sm:flex gap-10">
                                                <Button
                                                    type="primary"
                                                    className="shadow-none! min-w-90! h-40!"
                                                    onClick={() =>
                                                        handleAcceptRequest(
                                                            request._id
                                                        )
                                                    }
                                                >
                                                    Chấp nhận
                                                </Button>
                                                <Button
                                                    type="text"
                                                    danger
                                                    className="shadow-none! min-w-90! h-40!"
                                                    onClick={() =>
                                                        handleDeclineRequest(
                                                            request._id
                                                        )
                                                    }
                                                >
                                                    Từ chối
                                                </Button>
                                            </div>
                                            <div className="sm:hidden flex">
                                                <Dropdown
                                                    menu={{
                                                        items: [
                                                            {
                                                                key: 'accept',
                                                                label: 'Chấp nhận',
                                                                onClick: () =>
                                                                    handleAcceptRequest(
                                                                        request._id
                                                                    ),
                                                            },
                                                            {
                                                                key: 'decline',
                                                                label: 'Từ chối',
                                                                danger: true,
                                                                onClick: () =>
                                                                    handleDeclineRequest(
                                                                        request._id
                                                                    ),
                                                            },
                                                        ],
                                                    }}
                                                    trigger={['click']}
                                                >
                                                    <Button
                                                        type="text"
                                                        icon={
                                                            <MoreOutlined className="text-xl! text-gray-600!" />
                                                        }
                                                    />
                                                </Dropdown>
                                            </div>
                                        </List.Item>
                                    )}
                                />
                            ) : (
                                <div className="flex flex-col w-full h-full justify-center items-center">
                                    <Image
                                        src="/empty.svg"
                                        preview={false}
                                        alt="No conversation"
                                        width={200}
                                        height={200}
                                    />
                                    <Typography.Text className="text-gray-700! text-[16px]!">
                                        Không có lời mời đã nhận
                                    </Typography.Text>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Friend;
