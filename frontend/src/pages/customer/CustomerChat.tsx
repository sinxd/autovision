import CustomerLayout from "@/components/layout/CustomerLayout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Search, Image as ImageIcon, MessageSquare, Loader2, ChevronLeft } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import * as chatService from "@/lib/chatService";
import { useChatRealtime, gulirKePesanTerakhir, useGulirSaatKeyboard } from "@/lib/realtime";
import { ProfilPenggunaDialog } from "@/components/shared/ProfilPenggunaDialog";
import api, { getFileUrl } from "@/lib/api";

export default function CustomerChat() {
  const { user } = useAuth();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const targetUserId = queryParams.get('userId');
  const [contacts, setContacts] = useState<any[]>([]);
  const [selectedContact, setSelectedContact] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState("");
  // Kolom pesan sedang difokus (keyboard HP terbuka): kartu chat dibuat lebih tinggi.
  const [mengetik, setMengetik] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  useGulirSaatKeyboard(scrollRef); // keyboard HP terbuka -> tetap tampilkan pesan terbaru
  const [profilId, setProfilId] = useState<number | null>(null); // klik nama di kepala chat -> profil
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const selectedContactRef = useRef<any>(null);
  useEffect(() => { selectedContactRef.current = selectedContact; }, [selectedContact]);

  const refreshContacts = async () => {
    try {
      const data = await chatService.getContacts();
      const sel = selectedContactRef.current;
      setContacts(sel && !data.find((c: any) => c.id === sel.id) ? [sel, ...data] : data);
    } catch { /* abaikan */ }
  };

  // Pesan baru diterima secara waktu nyata (Socket.IO). Bila percakapannya
  // sedang dibuka, muat ulang pesan (sekaligus menandai sudah dibaca);
  // daftar kontak ikut diperbarui untuk urutan & badge unread.
  const realtime = useChatRealtime((msg) => {
    const sel = selectedContactRef.current;
    const myId = Number(user?.id);
    const lawan = Number(msg.sender_id) === myId ? Number(msg.receiver_id) : Number(msg.sender_id);
    if (sel && Number(sel.id) === lawan) {
      chatService.getMessages(sel.id).then(setMessages).catch(() => {});
    }
    refreshContacts();
  });

  // Polling hanya cadangan: cepat bila koneksi waktu nyata terputus.
  useEffect(() => {
    const i = setInterval(refreshContacts, realtime ? 30000 : 6000);
    return () => clearInterval(i);
  }, [realtime]);

  useEffect(() => {
    const fetchContacts = async () => {
      try {
        const data = await chatService.getContacts();
        
        let finalContacts = [...data];
        
        // If targetUserId is provided and not in contacts, fetch that user
        if (targetUserId) {
            const exists = data.find((c: any) => c.id.toString() === targetUserId.toString());
            if (!exists) {
                try {
                    const response = await api.get(`/auth/users/${targetUserId}`);
                    finalContacts = [response.data, ...data];
                    setSelectedContact(response.data);
                } catch (err) {
                    console.error("Failed to fetch target user", err);
                }
            } else {
                setSelectedContact(exists);
            }
        } else if (data.length > 0 && !selectedContact) {
            // Auto-pilih hanya di desktop; di mobile tampilkan daftar dulu.
            if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                setSelectedContact(data[0]);
            }
        }

        setContacts(finalContacts);
      } catch (error) {
        console.error("Failed to fetch contacts", error);
      } finally {
        setLoading(false);
      }
    };
    fetchContacts();
  }, [targetUserId]);

  useEffect(() => {
    if (selectedContact) {
      const fetchMessages = async () => {
        try {
          const data = await chatService.getMessages(selectedContact.id);
          setMessages(data);
          setContacts((prev) => prev.map((c: any) => c.id === selectedContact.id ? { ...c, unread_count: 0 } : c));
        } catch (error) {
          console.error("Failed to fetch messages", error);
        }
      };
      fetchMessages();
      const interval = setInterval(fetchMessages, realtime ? 30000 : 5000); // cadangan bila socket terputus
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

  const handleSend = async () => {
    if (!inputText.trim() || !selectedContact) return;
    
    try {
        await chatService.sendMessage(selectedContact.id, inputText);
        setInputText("");
        const data = await chatService.getMessages(selectedContact.id);
        setMessages(data);
        refreshContacts();
    } catch (error: any) {
        console.error("Failed to send message", error);
        toast.error(error.response?.data?.message || "Gagal mengirim pesan.");
    }
  };

  const handleSendImage = async (file: File) => {
    if (!file || !selectedContact) return;
    setUploadingImage(true);
    try {
        const formData = new FormData();
        formData.append('inspection_image', file);
        // Endpoint upload khusus chat (terbuka utk semua role yang login).
        const res = await api.post('/chat/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        await chatService.sendMessage(selectedContact.id, `[img]${res.data.filePath}`);
        const data = await chatService.getMessages(selectedContact.id);
        setMessages(data);
        refreshContacts();
    } catch (error: any) {
        console.error("Failed to send image", error);
        toast.error(error.response?.data?.message || "Gagal mengirim gambar.");
    } finally {
        setUploadingImage(false);
    }
  };
  return (
    <CustomerLayout>
      {/* Di HP judul halaman disembunyikan agar ruang chat (dan keyboard) lebih lega */}
      <div className="hidden md:block">
      <PageHeader 
        title="Chat Inspektor" 
        subtitle="Komunikasikan kebutuhan inspeksi Anda langsung dengan teknisi di lapangan."
      />
      </div>

      {/* Tinggi di HP = layar terlihat (dvh) dikurangi header, menu bawah & jarak tepi;
          saat mengetik menu bawah disembunyikan (CustomerLayout) sehingga kartu ikut memanjang. */}
      <Card className={cn(
        mengetik ? "h-[calc(100dvh-6rem)]" : "h-[calc(100dvh-10rem)]",
        "min-h-[18rem] md:h-[calc(100vh-14rem)] border-none shadow-xl shadow-slate-200/50 py-0 gap-0 overflow-hidden flex flex-col md:flex-row rounded-2xl")}>
        {/* Sidebar */}
        <div className={cn(
            "w-full md:w-80 border-r flex-col h-full min-h-0 bg-white",
            selectedContact ? "hidden md:flex" : "flex"
        )}>
            <div className="p-4 border-b">
                <h3 className="font-bold text-slate-800 mb-4 px-2">Percakapan Aktif</h3>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <Input placeholder="Cari inspektor..." className="pl-10 rounded-xl bg-slate-50 border-none" />
                </div>
            </div>
            <ScrollArea className="flex-1 min-h-0">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-12">
                        <Loader2 className="h-8 w-8 text-blue-600 animate-spin mb-4" />
                        <p className="text-slate-400 text-xs font-bold uppercase">Memuat...</p>
                    </div>
                ) : contacts.length > 0 ? (
                    contacts.map((contact) => {
                        const isActive = selectedContact?.id === contact.id;

                        return (
                            <div 
                                key={contact.id} 
                                className={cn(
                                    "p-4 border-b cursor-pointer transition-all hover:bg-slate-50",
                                    isActive && "bg-blue-50 border-r-4 border-r-blue-600"
                                )}
                                onClick={() => setSelectedContact(contact)}
                            >
                                <div className="flex items-center gap-3">
                                    <Avatar className="h-12 w-12 ring-2 ring-white">
                                        <AvatarImage src={contact.avatar} />
                                        <AvatarFallback>{contact.name?.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-center mb-1">
                                            <h4 className={cn("font-bold text-sm text-slate-900 truncate", contact.unread_count > 0 && "font-black")}>{contact.name}</h4>
                                            {contact.unread_count > 0 && !isActive && (
                                                <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                                                    {contact.unread_count > 99 ? '99+' : contact.unread_count}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">{contact.role}</p>
                                        <p className={cn("text-xs truncate", contact.unread_count > 0 ? "text-slate-800 font-semibold" : "text-slate-500")}>{contact.email}</p>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="p-8 text-center text-slate-400">
                        <p className="text-xs font-bold uppercase tracking-widest">Belum ada percakapan</p>
                    </div>
                )}
            </ScrollArea>
        </div>

        {/* Chat Area */}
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
                                <Avatar className="ring-2 ring-blue-50">
                                    <AvatarImage src={selectedContact.avatar} />
                                    <AvatarFallback>{selectedContact.name?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <h3 className="font-bold text-slate-900 leading-none hover:text-blue-600 hover:underline">{selectedContact.name}</h3>
                                    <p className="text-[10px] font-bold text-slate-400 tracking-widest uppercase mt-1.5">
                                        {selectedContact.role}
                                    </p>
                                </div>
                            </button>
                        </div>
                    </header>

                    <ScrollArea className="flex-1 min-h-0 p-6">
                        <div className="space-y-6">
                            {messages.map((msg: any) => {
                                const isMe = msg.sender_id === user?.id;
                                return (
                                    <div key={msg.id} className={cn("flex flex-col animate-in fade-in slide-in-from-bottom-2", isMe ? "items-end" : "items-start")}>
                                        <div className={cn(
                                            "max-w-[75%] rounded-2xl text-sm shadow-sm relative break-words [overflow-wrap:anywhere] whitespace-pre-wrap",
                                            typeof msg.message === 'string' && msg.message.startsWith('[img]') ? "p-1.5" : "p-4",
                                            isMe ? "bg-blue-600 text-white rounded-tr-none" : "bg-white text-slate-800 rounded-tl-none border border-slate-100"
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
                                            <span className={cn(
                                                "text-[9px] absolute -bottom-5 font-bold uppercase tracking-tighter whitespace-nowrap",
                                                isMe ? "right-0 text-slate-400" : "left-0 text-slate-400"
                                            )}>
                                                {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                            <div ref={scrollRef} />
                        </div>
                    </ScrollArea>

                    <div className="p-4 bg-white border-t">
                        <div className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-2">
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
                                variant="ghost"
                                size="icon"
                                className="text-slate-400 hover:text-blue-600 shrink-0"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploadingImage}
                                title="Kirim foto"
                            >
                                {uploadingImage ? <Loader2 size={20} className="animate-spin" /> : <ImageIcon size={20} />}
                            </Button>
                            <Input 
                                placeholder="Tulis pesan..." 
                                className="border-none bg-transparent focus-visible:ring-0 shadow-none px-0 h-10" 
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                onFocus={() => setMengetik(true)}
                                onBlur={() => setMengetik(false)}
                            />
                            <Button 
                                className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 h-10 w-10 p-0 rounded-xl shrink-0 shadow-lg shadow-blue-200" 
                                onClick={handleSend}
                                // tetap fokus di kolom pesan agar keyboard HP tidak tertutup setelah mengirim
                                onMouseDown={(e) => e.preventDefault()}
                                disabled={!inputText.trim()}
                            >
                                <Send size={18} />
                            </Button>
                        </div>
                    </div>
                </>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 opacity-30">
                    <MessageSquare size={80} className="mb-4" />
                    <p className="font-bold text-xl uppercase tracking-widest">Pesan Belum Dipilih</p>
                </div>
            )}
        </div>
      </Card>
      <ProfilPenggunaDialog userId={profilId} onClose={() => setProfilId(null)} />
    </CustomerLayout>
  );
}

function Info(props: any) {
    return (
      <svg
        {...props}
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
      </svg>
    )
  }
