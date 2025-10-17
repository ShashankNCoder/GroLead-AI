import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Crown } from "lucide-react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useUser } from "@/contexts/AuthContext";

interface ScoredLead {
  id: number;
  name: string;
  aiScore: number;
  product: string;
  incomeLevel: string;
  bestContactTime: string;
  status: string;
}

interface Lead {
  id: number;
  name: string;
  product: string;
  income_level: string;
  status: string;
}

interface ScoringResult {
  lead_id: number;
  score: number;
  best_contact_time: string;
}

export default function StatsCards() {
  const { user } = useUser();
  
  const { data: scoredLeads, isLoading, error } = useQuery<ScoredLead[]>({
    queryKey: ["scored-leads"],
    queryFn: async () => {
      try {
        const res = await fetch('/api/leads');
        if (!res.ok) throw new Error('Failed to fetch leads');
        const json = await res.json();
        const leadsData: any[] = Array.isArray(json.leads) ? json.leads : [];

        // Filter leads that already have ai_score and map to display type
        const leadsWithScores = leadsData
          .filter((lead: any) => (lead.ai_score ?? lead.aiScore ?? 0) > 0)
          .map((lead: any) => ({
            id: lead.id ?? lead._id ?? lead._id?.$oid ?? lead._id?.toString?.() ?? undefined,
            name: lead.name,
            aiScore: lead.ai_score ?? lead.aiScore ?? 0,
            product: lead.product,
            incomeLevel: lead.income_level ?? lead.incomeLevel ?? '',
            bestContactTime: lead.best_contact_time ?? lead.bestContactTime ?? '',
            status: lead.status,
          }))
          .sort((a: any, b: any) => b.aiScore - a.aiScore)
          .slice(0, 3);

        return leadsWithScores as ScoredLead[];
      } catch (err) {
        console.error('Error fetching scored leads:', err);
        throw new Error(err instanceof Error ? err.message : 'Failed to fetch scored leads');
      }
    },
    retry: 2,
    staleTime: 30000
  });

  const getGradientColor = (index: number) => {
    const gradients = [
      "from-yellow-400 to-amber-500",
      "from-blue-400 to-indigo-500",
      "from-green-400 to-emerald-500"
    ];
    return gradients[index % gradients.length];
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const formatContactTime = (time: string) => {
    if (!time) return "Time not set";
    
    try {
      const date = new Date(time);
      if (isNaN(date.getTime())) {
        throw new Error("Invalid date");
      }
      return date.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error("Error formatting time:", error);
      return "Invalid time";
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <h3 className="text-lg font-semibold">Top Scoring Leads</h3>
            <Crown className="h-5 w-5 text-yellow-500" />
          </div>
          <Badge variant="secondary" className="bg-yellow-100 text-yellow-700">
            AI Score Ranking
          </Badge>
        </div>
        
        <div className="space-y-3">
          {isLoading ? (
            <div className="text-center py-6 text-slate-400">
              <p className="text-sm font-medium">Loading leads...</p>
            </div>
          ) : error ? (
            <div className="text-center py-6 text-red-400">
              <p className="text-sm font-medium">Error loading leads</p>
              <p className="text-xs mt-1">{error instanceof Error ? error.message : 'Unknown error occurred'}</p>
            </div>
          ) : scoredLeads && scoredLeads.length > 0 ? (
            scoredLeads.map((lead, index) => (
              <motion.div
                key={lead.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
                className="flex items-center justify-between p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <div className={`w-10 h-10 bg-gradient-to-br ${getGradientColor(index)} rounded-full flex items-center justify-center text-white font-semibold`}>
                    {getInitials(lead.name)}
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">{lead.name}</p>
                    <div className="flex items-center space-x-2">
                      <p className="text-sm text-slate-500">{lead.product}</p>
                      <span className="text-slate-300">•</span>
                      <p className="text-sm text-slate-500">{lead.incomeLevel}</p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <Badge className="bg-green-100 text-green-700">
                    Score: {lead.aiScore}
                  </Badge>
                  <Badge variant="outline" className="text-slate-600">
                    {formatContactTime(lead.bestContactTime)}
                  </Badge>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="text-center py-6 text-slate-400">
              <p className="text-sm font-medium">No leads scored yet</p>
              <p className="text-xs mt-1">Add leads and run AI scoring to see top performers</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
