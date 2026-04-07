export interface School {
  id: string
  name: string
  category: string
  region: string
  paper_count: number
  cited_count: number
  core_paper_count: number
  latest_update: string
}

export interface RankingItem {
  rank: number
  school: School
  change: number
  paper_count: number
  cited_count: number
  core_ratio: number
  avg_cited: number
}

export interface Statistics {
  total_papers: number
  total_schools: number
  total_cited: number
  year_papers: number
  month_papers: number
  cnki_papers: number
  wos_papers: number
  last_sync: string
}

export interface TrendDataPoint {
  month: string
  count: number
  cnki: number
  wos: number
}

export interface DistributionDataPoint {
  name: string
  value: number
  percentage: number
}

export interface Paper {
  id: string
  school_category: string
  school_name: string
  school_id?: string
  region: string
  page: number
  seq: number
  title: string
  url: string
  authors: string
  source: string
  publish_date: string
  database: string
  cited: number
  downloads: string
  is_core?: boolean
}