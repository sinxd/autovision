import api from './api';

export const getContacts = async () => {
  const response = await api.get('/chat/contacts');
  return response.data;
};

export const getMessages = async (otherUserId: number | string) => {
  const response = await api.get(`/chat/messages/${otherUserId}`);
  return response.data;
};

export const sendMessage = async (receiverId: number | string, message: string, bookingId?: number | string) => {
  const response = await api.post('/chat/messages', {
    receiver_id: receiverId,
    message,
    booking_id: bookingId
  });
  return response.data;
};
