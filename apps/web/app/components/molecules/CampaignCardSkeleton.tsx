export function CampaignCardSkeleton({ index = 0 }: { index?: number }) {
    return (
        <article style={{ "--i": Math.min(index, 8) } as React.CSSProperties} className="animate-fade-in rounded-2xl border border-line bg-surface px-4 py-5 sm:px-5">
            <div className="animate-pulse space-y-4">
                <div className="h-6 w-44 rounded-xl bg-raised" />
                <div className="h-5 w-72 rounded-xl bg-raised" />
                <div className="h-10 w-full rounded-xl bg-raised" />
            </div>
        </article>
    );
}
