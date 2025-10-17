import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import type { Lead, InsertLead } from "@shared/schema";

export function useLeads() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    data: leads = [],
    isLoading,
    error,
  } = useQuery<Lead[]>({
    queryKey: ["leads"],
    queryFn: async () => {
      const res = await fetch(`/api/leads`);
      if (!res.ok) throw new Error("Failed to fetch leads");
      const json = await res.json();
      return (json.leads || []) as unknown as Lead[];
    },
  });

  const createLeadMutation = useMutation({
    mutationFn: async (leadData: InsertLead) => {
      const res = await fetch(`/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leadData),
      });
      if (!res.ok) throw new Error("Failed to create lead");
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Lead Created",
        description: "New lead has been added successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create lead.",
        variant: "destructive",
      });
    },
  });

  const updateLeadMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Lead> }) => {
      const res = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update lead");
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Lead Updated",
        description: "Lead has been updated successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update lead.",
        variant: "destructive",
      });
    },
  });

  const deleteLeadMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/leads/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete lead");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Lead Deleted",
        description: "Lead has been deleted successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete lead.",
        variant: "destructive",
      });
    },
  });

  const scoreLeadMutation = useMutation({
    mutationFn: async (id: number) => {
      // Fetch lead from cache
      const existing = queryClient.getQueryData<Lead[]>(["leads"]) || [];
      const lead = existing.find(l => (l as any).id === id);
      if (!lead) throw new Error("Lead not found");

      const score = calculateLeadScore(lead);
      const res = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiScore: score }),
      });
      if (!res.ok) throw new Error("Failed to score lead");
      return await res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Lead Scored",
        description: "Lead has been scored successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Scoring Failed",
        description: error.message || "Failed to score lead.",
        variant: "destructive",
      });
    },
  });

  const batchScoreMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/leads`);
      if (!res.ok) throw new Error("Failed to fetch leads");
      const json = await res.json();
      const leads = (json.leads || []) as Lead[];
      // naive batch via sequential PATCH
      for (const lead of leads) {
        const score = calculateLeadScore(lead);
        await fetch(`/api/leads/${(lead as any).id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ aiScore: score }),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Batch Scoring Complete",
        description: "All leads have been scored successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Scoring Failed",
        description: error.message || "Failed to score leads.",
        variant: "destructive",
      });
    },
  });

  // Helper function to calculate lead score
  const calculateLeadScore = (lead: Lead) => {
    let score = 50; // Base score
    
    // Add points based on lead data
    if (lead.status === "converted") score += 20;
    if (lead.pastInteractions && lead.pastInteractions > 0) score += 10;
    if (lead.incomeLevel) score += 10;
    
    return Math.min(100, score); // Cap at 100
  };

  // Helper functions
  const getLeadsByStatus = (status: string) => {
    return leads.filter(lead => lead.status === status);
  };

  const getHighPriorityLeads = (threshold: number = 80) => {
    return leads
      .filter(lead => (lead.aiScore || 0) >= threshold)
      .sort((a, b) => (b.aiScore || 0) - (a.aiScore || 0));
  };

  const getLeadsByProduct = (product: string) => {
    return leads.filter(lead => lead.product === product);
  };

  const getLeadsByCity = (city: string) => {
    return leads.filter(lead => lead.city === city);
  };

  const getLeadStats = () => {
    const total = leads.length;
    const converted = leads.filter(lead => lead.status === "converted").length;
    const contacted = leads.filter(lead => lead.status === "contacted").length;
    const newLeads = leads.filter(lead => lead.status === "new").length;
    const dropped = leads.filter(lead => lead.status === "dropped").length;
    
    const avgScore = total > 0 
      ? Math.round(leads.reduce((sum, lead) => sum + (lead.aiScore || 0), 0) / total)
      : 0;

    const conversionRate = total > 0 
      ? ((converted / total) * 100).toFixed(1)
      : "0.0";

    return {
      total,
      converted,
      contacted,
      newLeads,
      dropped,
      avgScore,
      conversionRate,
    };
  };

  return {
    // Data
    leads,
    isLoading,
    error,

    // Mutations
    createLead: createLeadMutation.mutate,
    updateLead: updateLeadMutation.mutate,
    deleteLead: deleteLeadMutation.mutate,
    scoreLead: scoreLeadMutation.mutate,
    batchScore: batchScoreMutation.mutate,

    // Mutation states
    isCreating: createLeadMutation.isPending,
    isUpdating: updateLeadMutation.isPending,
    isDeleting: deleteLeadMutation.isPending,
    isScoring: scoreLeadMutation.isPending,
    isBatchScoring: batchScoreMutation.isPending,

    // Helper functions
    getLeadsByStatus,
    getHighPriorityLeads,
    getLeadsByProduct,
    getLeadsByCity,
    getLeadStats,
  };
}

export function useLead(id: number) {
  const { data: lead, isLoading, error } = useQuery<Lead>({
    queryKey: ["leads", id],
    queryFn: async () => {
      const res = await fetch(`/api/leads`);
      if (!res.ok) throw new Error("Failed to fetch leads");
      const json = await res.json();
      const all = (json.leads || []) as any[];
      const found = all.find((l) => l.id === id || l._id === id);
      if (!found) throw new Error("Lead not found");
      return found as Lead;
    },
  });

  return { lead, isLoading, error };
}
