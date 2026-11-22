import AdminLayout from "@/components/layout/AdminLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Search, MessageSquare, Loader2, Plus, ChevronLeft, Image as ImageIcon } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import api, { getFileUrl } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useChatRealtime, gulirKePesanTerakhir, useGulirSaatKeyboard } from "@/lib/realtime";
import { ProfilPenggunaDialog } from "@/components/shared/ProfilPenggunaDialog";
import { toast } from "sonner";
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle,
    DialogTrigger 
} from "@/components/ui/dialog";

export default function AdminChat() {
  const { user: currentUser } = useAuth();
  const [activeChats, setActiveChats] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [selectedContact, setSelectedContact] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isMessagesLoading, setIsMessagesLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState("");
  
  const scrollRef = useRef<HTMLDivElement>(null);
  useGulirSaatKeyboard(scrollRef); // keyboard HP terbuka -> tetap tampilkan pesan terbaru
  const [profilId, setProfilId] = useState<number | null>(null); // klik nama di kepala chat -> profil
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const fetchActiveChats = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await api.get('/chat/contacts');
      setActiveChats(res.data);
    } catch (error) {
      if (!silent) toast.error("Gagal memuat daftar chat.");
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const fetchAllUsers = async () => {
    try {
        const res = await api.get('/admin/users');
        setAllUsers(res.data);
    } catch (error) { console.error(error); }
  };

  const fetchMessages = async (userId: string) => {
    setIsMessagesLoading(true);
    try {
      const res = await api.get(`/chat/messages/${userId}`);
      setMessages(res.data);
    } catch (error) {
      toast.error("Gagal memuat pesan.");
    } finally {
      setIsMessagesLoading(false);
    }
  };

  // Pesan baru diterima secara waktu nyata (Socket.IO).
  const selectedContactRef = useRef<any>(null);
  useEffect(() => { selectedContactRef.current = selectedContact; }, [selectedContact]);
  const realtime = useChatRealtime((msg) => {
    const sel = selectedContactRef.current;
    const myId = Number(currentUser?.id);
    const lawan = Number(msg.sender_id) === myId ? Number(msg.receiver_id) : Number(msg.sender_id);
    if (sel && Number(sel.id) === lawan) {
      api.get(`/chat/messages/${sel.id}`).then((res) => setMessages(res.data)).catch(() => {});
    }
    fetchActiveChats(true);
  });

  useEffect(() => {
    fetchActiveChats();
    fetchAllUsers();
  }, []);

  // Polling hanya cadangan: cepat bila koneksi waktu nyata terputus.
  useEffect(() => {
    const i = setInterval(() => fetchActiveChats(true), realtime ? 30000 : 6000);
    return () => clearInterval(i);
  }, [realtime]);

  useEffect(() => {
    if (selectedContact) {
      fetchMessages(selectedContact.id);
      // pesan dibuka -> bersihkan badge unread
      setActiveChats((prev: any[]) => prev.map((c: any) => c.id === selectedContact.id ? { ...c, unread_count: 0 } : c));
      const interval = setInterval(() => fetchMessages(selectedContact.id), realtime ? 30000 : 5000);
      return () => clearInterval(interval);
    }
  }, [selectedContact, realtime]);

  // Gulir ke pesan terbaru hanya saat ada pesan baru atau kontak berganti,
  // supaya polling tidak menarik paksa saat pengguna sedang membaca pesan lama.
  const idPesanTerakhir = messages.length ? messages[messages.length - 1].id : null;
  const kontakSebelumnya = useRef<any>(null);
  useEffect(() => {
    const gantiKontak = kontakSebelumnya.current !== selectedContact?.id;
    kontakSebelumnya.current = selectedContact?.id;
    gulirKePesanTerakhir(scrollRef.current, !gantiKontak);
  }, [idPesanTerakhir, selectedContact?.id]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedContact) return;

    try {
      await api.post('/chat/messages', {
        receiver_id: selectedContact.id,
        message: newMessage
      });
      setNewMessage("");
      fetchMessages(selectedContact.id);
      fetchActiveChats(true); // Refresh (silent) urutan & unread
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengirim pesan.");
    }
  };

  const handleSendImage = async (file: File) => {
    if (!file || !selectedContact) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('inspection_image', file);
      const res = await api.post('/chat/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      await api.post('/chat/messages', {
        receiver_id: selectedContact.id,
        message: `[img]${res.data.filePath}`
      });
      fetchMessages(selectedContact.id);
      fetchActiveChats(true);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Gagal mengirim foto.");
    } finally {
      setUploadingImage(false);
    }
  };

  const startNewChat = (user: any) => {
      setSelectedContact(user);
      setIsNewChatOpen(false);
      // Check if user is already in activeChats, if not, we can either wait for a message or add it locally
      if (!activeChats.find(c => c.id === user.id)) {
          setActiveChats([user, ...activeChats]);
      }
  };

  const filteredActiveChats = activeChats.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredUsers = allUsers.filter(u => 
    u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearchTerm.toLowerCase())
  );

  return (
    <AdminLayout>
      {/* Di HP judul halaman disembunyikan agar ruang chat (dan keyboard) lebih lega */}
      <div className="hidden md:block">
      <PageHeader 
        title="Pusat Pesan" 
        subtitle="Chat langsung dengan customer dan inspektor untuk koordinasi layanan."
      />
      </div>

      {/* Tinggi di HP = layar terlihat (dvh) dikurangi header & jarak tepi */}
      <Card className="h-[calc(100dvh-6rem)] min-h-[18rem] md:h-[calc(100vh-12rem)] py-0 gap-0 border-none shadow-sm overflow-hidden flex flex-col md:flex-row">
        {/* Sidebar Chat List */}
        <div className={cn(
            "w-full md:w-80 border-r flex-col h-full min-h-0 bg-white",
            selectedContact ? "hidden md:flex" : "flex"
        )}>
            <div className="p-4 border-b space-y-3">
                <Button 
                    className="w-full bg-blue-600 hover:bg-blue-700 h-10 gap-2"
                    onClick={() => setIsNewChatOpen(true)}
                >
                    <Plus size={18} /> Chat Baru
                </Button>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <Input 
                        placeholder="Cari chat..." 
                        className="pl-10 h-9 text-sm" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>
            <ScrollArea className="flex-1 min-h-0">
                {isLoading ? (
                    <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-slate-300" /></div>
                ) : (
                    filteredActiveChats.map((contact) => (
                        <div 
                            key={contact.id} 
                            className={cn(
                                "p-4 border-b cursor-pointer transition-colors hover:bg-slate-50",
                                selectedContact?.id === contact.id && "bg-blue-50 border-r-4 border-r-blue-600"
                            )}
                            onClick={() => setSelectedContact(contact)}
                        >
                            <div className="flex items-center gap-3">
                                <Avatar className="h-10 w-10">
                                    <AvatarImage src={contact.avatar} />
                                    <AvatarFallback>{contact.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-center gap-2">
                                        <h4 className={cn("font-bold text-sm text-slate-900 truncate", contact.unread_count > 0 && "font-black")}>{contact.name}</h4>
                                        {contact.unread_count > 0 && selectedContact?.id !== contact.id && (
                                            <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                                                {contact.unread_count > 99 ? '99+' : contact.unread_count}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500 truncate mt-0.5 capitalize">{contact.role}</p>
                                </div>
                            </div>
                        </div>
                    ))
                )}
                {!isLoading && filteredActiveChats.length === 0 && (
                    <div className="p-10 text-center text-slate-400 text-sm italic">Belum ada percakapan aktif</div>
                )}
            </ScrollArea>
        </div>

        {/* Chat Panel */}
        <div className={cn(
            "flex-1 min-h-0 min-w-0 flex-col h-full bg-slate-50/30",
            selectedContact ? "flex" : "hidden md:flex"
        )}>
            {selectedContact ? (
                <>
                    <header className="p-4 border-b bg-white flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => setSelectedContact(null)}
                                className="md:hidden p-2 -ml-2 hover:bg-slate-100 rounded-lg shrink-0"
                                aria-label="Kembali ke daftar"
                            >
                                <ChevronLeft size={22} />
                            </button>
                            <button type="button" onClick={() => setProfilId(selectedContact.id)} title="Lihat profil"
                                className="flex items-center gap-3 text-left rounded-lg -m-1 p-1 hover:bg-slate-50">
                                <Avatar>
                                    <AvatarImage src={selectedContact.avatar} />
                                    <AvatarFallback>{selectedContact.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <h3 className="font-bold text-slate-900 hover:text-blue-600 hover:underline">{selectedContact.name}</h3>
                                    <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">{selectedContact.role}</span>
                                </div>
                            </button>
                        </div>
                    </header>

                    <ScrollArea className="flex-1 min-h-0 p-6">
                        <div className="space-y-4">
                            {isMessagesLoading && messages.length === 0 ? (
                                <div className="flex justify-center py-10"><Loader2 className="animate-spin text-slate-300" /></div>
                            ) : (
                                messages.map((msg: any) => (
                                    <div key={msg.id} className={cn("flex flex-col", msg.sender_id === currentUser?.id ? "items-end" : "items-start")}>
                                        <div className={cn(
                                            "max-w-[75%] rounded-2xl text-sm shadow-sm break-words [overflow-wrap:anywhere] whitespace-pre-wrap",
                                            typeof msg.message === 'string' && msg.message.startsWith('[img]') ? "p-1.5" : "p-3",
                                            msg.sender_id === currentUser?.id 
                                                ? "bg-blue-600 text-white rounded-tr-none" 
                                                : "bg-white text-slate-800 rounded-tl-none border"
                                        )}>
                                            {typeof msg.message === 'string' && msg.message.startsWith('[img]') ? (
                                                <img
                                                    src={getFileUrl(msg.message.slice(5))}
                                                    alt="Lampiran foto"
                                                    className="rounded-xl max-w-full max-h-64 object-cover cursor-pointer"
                                                    onClick={() => window.open(getFileUrl(msg.message.slice(5)), '_blank')}
                                                />
                                            ) : (
                                                msg.message
                                            )}
                                        </div>
                                        <span className="text-[9px] text-slate-400 mt-1">
                                            {new Date(msg.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                ))
                            )}
                            <div ref={scrollRef} />
                        </div>
                    </ScrollArea>

                    <form onSubmit={handleSendMessage} className="p-4 bg-white border-t flex gap-2">
                        <input
                            type="file"
                            accept="image/*"
                            ref={fileInputRef}
                            className="hidden"
                            onChange={(e) => {
                                if (e.target.files?.[0]) handleSendImage(e.target.files[0]);
                                e.target.value = '';
                            }}
                        />
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-slate-400 hover:text-blue-600 shrink-0"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploadingImage}
                            title="Kirim foto"
                        >
                            {uploadingImage ? <Loader2 size={18} className="animate-spin" /> : <ImageIcon size={18} />}
                        </Button>
                        <Input 
                            placeholder="Ketik pesan..." 
                            className="flex-1" 
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                        />
                        {/* onMouseDown: tetap fokus di kolom pesan agar keyboard HP tidak tertutup setelah mengirim */}
                        <Button type="submit" size="icon" className="bg-blue-600 shrink-0" onMouseDown={(e) => e.preventDefault()}>
                            <Send size={18} />
                        </Button>
                    </form>
                </>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                    <div className="bg-slate-100 p-6 rounded-full mb-4">
                        <MessageSquare size={48} className="opacity-20" />
                    </div>
                    <p className="font-bold text-slate-600">Pusat Pesan Admin</p>
                    <p className="text-sm max-w-xs text-center mt-2">Pilih salah satu percakapan aktif atau klik "Chat Baru" untuk menghubungi pengguna lain.</p>
                </div>
            )}
        </div>
      </Card>

      <ProfilPenggunaDialog userId={profilId} lengkap onClose={() => setProfilId(null)} />

      {/* New Chat Dialog */}
      <Dialog open={isNewChatOpen} onOpenChange={setIsNewChatOpen}>
          <DialogContent className="max-w-md p-0 overflow-hidden">
              <DialogHeader className="p-6 pb-0">
                  <DialogTitle className="text-xl font-bold">Mulai Chat Baru</DialogTitle>
                  <div className="mt-4 relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                      <Input 
                        placeholder="Cari nama atau email..." 
                        className="pl-10"
                        value={userSearchTerm}
                        onChange={(e) => setUserSearchTerm(e.target.value)}
                      />
                  </div>
              </DialogHeader>
              <ScrollArea className="h-[400px] mt-4">
                  <div className="px-2 pb-4">
                      {filteredUsers.map(u => (
                          <div 
                            key={u.id} 
                            className="flex items-center gap-3 p-3 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors"
                            onClick={() => startNewChat(u)}
                          >
                              <Avatar className="h-10 w-10">
                                  <AvatarImage src={u.avatar} />
                                  <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                  <div className="flex justify-between items-center">
                                      <p className="font-bold text-sm text-slate-900 truncate">{u.name}</p>
                                      <Badge className={cn(
                                          "text-[9px] px-1.5 py-0",
                                          u.role === 'inspector' ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"
                                      )}>
                                          {u.role.toUpperCase()}
                                      </Badge>
                                  </div>
                                  <p className="text-xs text-slate-500 truncate">{u.email}</p>
                              </div>
                          </div>
                      ))}
                      {filteredUsers.length === 0 && (
                          <div className="py-20 text-center text-slate-400">Pengguna tidak ditemukan</div>
                      )}
                  </div>
              </ScrollArea>
          </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function Badge({ children, className }: { children: React.ReactNode, className?: string }) {
    return (
        <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold border", className)}>
            {children}
        </span>
    );
}
