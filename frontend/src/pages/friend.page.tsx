import { useState } from "react";
import { Typography, List, Avatar, Button, Empty } from "antd";
import { UserOutlined, UserAddOutlined, UserDeleteOutlined } from "@ant-design/icons";

type TabType = 'friends-list' | 'sent-requests' | 'received-requests';

const Friend: React.FC = () => {
    const [activeTab, setActiveTab] = useState<TabType>('friends-list');

    // Mock data
    const friendsList = [
        { id: 1, name: 'Nguyễn Văn A', avatar: '', lastMessage: 'Chào bạn' },
        { id: 2, name: 'Trần Thị B', avatar: '', lastMessage: 'Ổn không?' },
        { id: 3, name: 'Phạm Văn C', avatar: '', lastMessage: 'Bây giờ online không?' },
    ];

    const sentRequests = [
        { id: 1, name: 'Lê Văn D', avatar: '', sentTime: '2 ngày trước' },
        { id: 2, name: 'Đỗ Thị E', avatar: '', sentTime: '1 ngày trước' },
    ];

    const receivedRequests = [
        { id: 1, name: 'Hoàng Văn F', avatar: '', sentTime: '3 ngày trước' },
        { id: 2, name: 'Vũ Thị G', avatar: '', sentTime: '5 giờ trước' },
    ];

    return <div className="w-full h-screen flex flex-col">
        <div className="flex flex-1">
            <div className="flex flex-col gap-10 border border-gray-300 w-300 py-30 px-10">
                <Typography.Text
                    onClick={() => setActiveTab('friends-list')}
                    className={`cursor-pointer py-12 px-16 rounded-lg ${activeTab === 'friends-list' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                >
                    Danh sách bạn bè
                </Typography.Text>
                <Typography.Text
                    onClick={() => setActiveTab('sent-requests')}
                    className={`cursor-pointer py-12 px-16 rounded-lg ${activeTab === 'sent-requests' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                >
                    Lời mời đã gửi
                </Typography.Text>
                <Typography.Text
                    onClick={() => setActiveTab('received-requests')}
                    className={`cursor-pointer py-12 px-16 rounded-lg ${activeTab === 'received-requests' ? 'bg-primary/15' : 'hover:bg-gray-100'}`}
                >
                    Lời mời đã nhận
                </Typography.Text>
            </div>

            <div className="flex-1 overflow-y-auto p-20">
                {activeTab === 'friends-list' && (
                    <div>
                        <Typography.Title level={4}>Danh sách bạn bè ({friendsList.length})</Typography.Title>
                        {friendsList.length > 0 ? (
                            <List
                                dataSource={friendsList}
                                renderItem={(friend) => (
                                    <List.Item className="border-b pb-4 mb-4">
                                        <List.Item.Meta
                                            avatar={<Avatar icon={<UserOutlined />} />}
                                            title={<Typography.Text strong>{friend.name}</Typography.Text>}
                                            description={friend.lastMessage}
                                        />
                                        <Button type="text" danger className="h-40!">
                                            Hủy kết bạn
                                        </Button>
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
                        <Typography.Title level={4}>Lời mời đã gửi ({sentRequests.length})</Typography.Title>
                        {sentRequests.length > 0 ? (
                            <List
                                dataSource={sentRequests}
                                renderItem={(request) => (
                                    <List.Item className="border-b pb-4 mb-4">
                                        <List.Item.Meta
                                            avatar={<Avatar icon={<UserOutlined />} />}
                                            title={<Typography.Text strong>{request.name}</Typography.Text>}
                                            description={`Gửi ${request.sentTime}`}
                                        />
                                        <Button type="text" danger className="h-40!">
                                            Hủy lời mời
                                        </Button>
                                    </List.Item>
                                )}
                            />
                        ) : (
                            <Empty description="Không có lời mời đã gửi" />
                        )}
                    </div>
                )}

                {activeTab === 'received-requests' && (
                    <div>
                        <Typography.Title level={4}>Lời mời đã nhận ({receivedRequests.length})</Typography.Title>
                        {receivedRequests.length > 0 ? (
                            <List
                                dataSource={receivedRequests}
                                renderItem={(request) => (
                                    <List.Item className="border-b pb-4 mb-4">
                                        <List.Item.Meta
                                            avatar={<Avatar icon={<UserOutlined />} />}
                                            title={<Typography.Text strong>{request.name}</Typography.Text>}
                                            description={`Gửi ${request.sentTime}`}
                                        />
                                        <div className="flex gap-10">
                                            <Button type="primary" className="shadow-none! min-w-90! h-40!">
                                                Chấp nhận
                                            </Button>
                                            <Button type="text" danger className="shadow-none! min-w-90! h-40!">
                                                Từ chối
                                            </Button>
                                        </div>
                                    </List.Item>
                                )}
                            />
                        ) : (
                            <Empty description="Không có lời mời đã nhận" />
                        )}
                    </div>
                )}
            </div>
        </div>

    </div>;
};

export default Friend;