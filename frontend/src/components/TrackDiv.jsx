import { CheckCircle2Icon, ListMusic, MoreHorizontal, RotateCw, Trash2, UploadCloud, XIcon } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";


export default function TrackDiv({
    index,
    track,
    filteredSongs,
    playPlaylist,
    activeMenu,
    setActiveMenu,
    setSongToAction,
    handleDelete,
    collectionData,
    backupStatuses,
    backupStatus,
    handleTrackBackUp,
    removeTrackFromBackUp,
}) {
    const {
        audioRef,
        currentTrack,
        queue,
        isPlaying,
        progress,
        volume,
        isShuffling,
        isRepeating,
        nextTrack,
        prevTrack,
        seek,
        playTrack,
        togglePlay,
        toggleShuffle,
        toggleRepeat,
        setQueue,
        setOriginalQueue,
        currentIndex,
    } = usePlayer();



    const isCurrent = currentTrack?.id === track?.id;

    return (
        <div>
            <div
                key={track.id}
                className={`group relative flex items-center gap-3 md:grid md:grid-cols-[60px_2fr_1fr_100px_50px] md:gap-4 px-3 py-3 md:px-6 md:py-4 rounded-xl md:rounded-2xl transition-all cursor-pointer border ${isCurrent
                    ? "bg-primary/5 border-primary/20 shadow-sm"
                    : "bg-surface border-transparent hover:border-slate-100 dark:hover:border-white/5 shadow-sm"
                    }`}
                onClick={() => playPlaylist(filteredSongs, index)}
            >
                <div className="w-8 md:w-auto flex justify-center text-sm font-bold text-text-muted shrink-0">
                    {isCurrent && isPlaying ? (
                        <div className="flex gap-1 items-end h-4">
                            <div className="w-1 bg-primary animate-bounce h-full" />
                            <div className="w-1 bg-primary animate-bounce h-2/3 [animation-delay:0.2s]" />
                            <div className="w-1 bg-primary animate-bounce h-full [animation-delay:0.4s]" />
                        </div>
                    ) : (
                        <span className={isCurrent ? "text-primary" : ""}>
                            {(index + 1).toString().padStart(2, "0")}
                        </span>
                    )}
                </div>

                <div className="flex-1 flex items-center gap-3 md:gap-4 min-w-0">
                    <div className="w-10 h-10 md:w-12 md:h-12 rounded-lg md:rounded-xl bg-slate-100 overflow-hidden shrink-0 shadow-sm border border-white/50">
                        <img
                            src={
                                track.images?.[2]?.url ||
                                track.album?.images?.[2]?.url
                            }
                            className="w-full h-full object-cover"
                            alt=""
                        />
                    </div>

                    <div className="flex flex-col min-w-0">
                        <span
                            className={`text-sm md:text-base font-bold truncate ${isCurrent ? "text-primary" : "text-text-main"
                                }`}
                        >
                            {track.title}
                        </span>

                        <span className="text-xs font-bold text-text-muted truncate uppercase tracking-tight">
                            {track.artists?.map((a) => a.name).join(", ")}
                        </span>
                    </div>
                </div>

                <div className="hidden md:block text-xs font-bold text-text-muted truncate uppercase tracking-tighter">
                    {track.album?.title || "Standalone"}
                </div>

                <div className="hidden md:block text-xs font-mono font-bold text-text-muted text-right">
                    {formatDuration(track.duration)}
                </div>

                {/* ACTION ICONS - Visible on Mobile */}
                <div className="relative flex items-center justify-end md:justify-center gap-1">
                    {backupStatus === "pending" && (
                        <div className="p-2">
                            <RotateCw
                                size={18}
                                className="animate-spin text-primary"
                            />
                        </div>
                    )}

                    {backupStatus === "complete" && (
                        <div className="p-2">
                            <CheckCircle2Icon size={20} className="text-primary" />
                        </div>
                    )}

                    {backupStatus === "failed" && (
                        <div
                            className="p-2"
                            onClick={(e) => {
                                e.stopPropagation();
                                removeTrackFromBackUp(track.id);
                                const newStatus = { ...backupStatuses };
                                delete newStatus[track.id];
                                setBackupStatuses(newStatus);
                            }}
                        >
                            <XIcon size={20} className="text-red-500" />
                        </div>
                    )}

                    {!backupStatus && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                handleTrackBackUp(track);
                            }}
                            className="p-2 rounded-xl hover:bg-bgMain text-text-muted transition-colors"
                            title="Back Up to Cloud"
                        >
                            <UploadCloud size={20} />
                        </button>
                    )}

                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenu(
                                activeMenu === track.id ? null : track.id,
                            );
                        }}
                        className="p-2 rounded-xl hover:bg-bgMain text-text-muted transition-colors"
                    >
                        <MoreHorizontal size={20} />
                    </button>

                    {activeMenu === track.id && (
                        <div
                            className="absolute right-8 md:right-full top-0 mr-0 md:mr-3 w-52 bg-surface border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden p-1"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => {
                                    setSongToAction(track.id);
                                    setActiveMenu(null);
                                }}
                                className="w-full flex items-center gap-3 px-4 py-3 text-xs font-bold text-text-main hover:bg-primary/5 rounded-xl transition-colors"
                            >
                                <ListMusic size={16} className="text-primary" />
                                Add to Playlist
                            </button>

                            <button
                                onClick={() => {
                                    handleTrackBackUp(track);
                                    setActiveMenu(null);
                                }}
                                className="w-full flex items-center gap-3 px-4 py-3 text-xs font-bold text-text-main hover:bg-primary/5 rounded-xl transition-colors"
                            >
                                <UploadCloud size={16} className="text-primary" />
                                {track.is_backed_up
                                    ? "Sync Complete"
                                    : "Cloud Backup"}
                            </button>

                            <div className="h-px bg-slate-100 dark:bg-white/5 my-1 mx-2" />

                            <button
                                onClick={() => handleDelete(track.id)}
                                className="w-full flex items-center gap-3 px-4 py-3 text-xs font-bold text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                            >
                                <Trash2 size={16} />
                                {collectionData.type === "Playlist"
                                    ? "Remove from List"
                                    : "Delete Permanent"}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}